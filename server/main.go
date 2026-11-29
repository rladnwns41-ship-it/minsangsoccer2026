package main

import (
	"encoding/json"
	"fmt"
	"log"
	"math"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

const (
	stepDT    = 1.0 / 60
	sendEvery = 2
	graceMS   = 10000
	staleMS   = 2500
	idleMS    = 60000
	maxRooms  = 200
	maxMsg    = 64 * 1024
)

type humanInfo struct {
	Name string `json:"name"`
	Team int    `json:"team"`
}

type Room struct {
	key        string
	sim        *Sim
	conns      map[string]*WSConn
	names      map[string]humanInfo
	order      []string
	gone       map[string]int64
	seen       map[string]int64
	awayAt     map[string]int64
	pzAcc      float64
	events     []Ev
	tick       int
	acc        float64
	emptyAt    int64
	startTeams [2]int
}

var (
	mu    sync.Mutex
	rooms = map[string]*Room{}
)

type cardJSON struct {
	Name  string         `json:"name"`
	Stats map[string]any `json:"stats"`
}

type specJSON struct {
	Kind      string            `json:"kind"`
	Half      float64           `json:"half"`
	Seed      float64           `json:"seed"`
	TeamNames []string          `json:"teamNames"`
	Squads    [][]*cardJSON     `json:"squads"`
	Humans    []json.RawMessage `json:"humans"`
	Ko        bool              `json:"ko"`
	Forms     []string          `json:"forms"`
	Tacs      []Tac             `json:"tacs"`
}

type inMsg struct {
	T      string          `json:"t"`
	Watch  bool            `json:"watch"`
	Room   string          `json:"room"`
	Start  any             `json:"start"`
	UID    string          `json:"uid"`
	Spec   *specJSON       `json:"spec"`
	Team   any             `json:"team"`
	Name   string          `json:"name"`
	Stats  map[string]any  `json:"stats"`
	Pos    any             `json:"pos"`
	X      *float64        `json:"x"`
	Z      *float64        `json:"z"`
	Vx     *float64        `json:"vx"`
	Vz     *float64        `json:"vz"`
	Yaw    *float64        `json:"yaw"`
	Pitch  *float64        `json:"pitch"`
	Sprint bool            `json:"sprint"`
	Jk     bool            `json:"jk"`
	Tp     *int            `json:"tp"`
	C      any             `json:"c"`
	A      json.RawMessage `json:"a"`
}

type actJSON struct {
	A     string   `json:"a"`
	Type  string   `json:"type"`
	Power float64  `json:"power"`
	Curve float64  `json:"curve"`
	Yaw   *float64 `json:"yaw"`
	Pitch *float64 `json:"pitch"`
	Side  float64  `json:"side"`
	K     int      `json:"k"`
}

func cut(s string, n int) string {
	r := []rune(s)
	if len(r) > n {
		r = r[:n]
	}
	return string(r)
}

func truthy(v any) bool {
	switch t := v.(type) {
	case nil:
		return false
	case bool:
		return t
	case float64:
		return t != 0 && !math.IsNaN(t)
	case string:
		return t != ""
	}
	return true
}

func clampF(v, a, b, d float64) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) || v == 0 {
		return d
	}
	return math.Max(a, math.Min(b, v))
}

func makeRoom(key string, sp *specJSON) *Room {
	kind := sp.Kind
	switch kind {
	case "11", "1v1", "3v3", "5v5", "7v7":
	default:
		kind = "11"
	}
	o := SimOpts{Seed: int64(clampF(sp.Seed, 1, 4294967295, 7)), HalfSeconds: clampF(sp.Half, 30, 1200, 240), Mode: kind, Knockout: sp.Ko}
	for t := 0; t < 2; t++ {
		if t < len(sp.Forms) {
			o.Forms[t] = sp.Forms[t]
		}
		if t < len(sp.Tacs) {
			o.Tacs[t] = sp.Tacs[t]
		}
	}
	for t := 0; t < 2 && t < len(sp.Squads); t++ {
		for i, c := range sp.Squads[t] {
			if i >= 11 {
				break
			}
			if c == nil {
				o.Squads[t] = append(o.Squads[t], nil)
				continue
			}
			o.Squads[t] = append(o.Squads[t], &Card{Name: cut(c.Name, 30), Stats: c.Stats})
		}
	}
	r := &Room{key: key, sim: NewSim(o), conns: map[string]*WSConn{}, names: map[string]humanInfo{}, gone: map[string]int64{}, seen: map[string]int64{}, awayAt: map[string]int64{}}
	for i, raw := range sp.Humans {
		if i >= 22 {
			break
		}
		var h []any
		if json.Unmarshal(raw, &h) != nil || len(h) < 3 {
			continue
		}
		uid, _ := h[0].(string)
		uid = cut(uid, 40)
		if uid == "" {
			continue
		}
		team := 0
		if truthy(h[1]) {
			team = 1
		}
		name, _ := h[2].(string)
		name = cut(name, 30)
		var st map[string]any
		if len(h) > 3 {
			st, _ = h[3].(map[string]any)
		}
		pos := ""
		if len(h) > 4 {
			if p, _ := h[4].(string); p == "GK" {
				pos = "GK"
			}
		}
		r.sim.AddHuman(uid, team, name, st, pos)
		r.names[uid] = humanInfo{name, team}
		r.order = append(r.order, uid)
		r.startTeams[team]++
	}
	rooms[key] = r
	return r
}

func (r *Room) forfeitCheck() {
	m := r.sim.m
	if m.phase == "fulltime" {
		return
	}
	var now [2]int
	for u := range r.conns {
		if h, ok := r.names[u]; ok {
			now[h.Team]++
		}
	}
	for t := 0; t < 2; t++ {
		if r.startTeams[t] > 0 && now[t] == 0 && now[1-t] > 0 {
			r.sim.Forfeit(t)
			return
		}
	}
}

func handle(ws *WSConn) {
	var room *Room
	uid := ""
	defer func() {
		ws.Close()
		mu.Lock()
		if room != nil && uid != "" && room.conns[uid] == ws {
			delete(room.conns, uid)
			if !strings.HasPrefix(uid, "w:") {
				room.gone[uid] = time.Now().UnixMilli()
			}
			if len(room.conns) == 0 {
				room.emptyAt = time.Now().UnixMilli()
			}
		}
		mu.Unlock()
	}()
	for {
		raw, err := ws.Read(maxMsg)
		if err != nil {
			return
		}
		var d inMsg
		if json.Unmarshal(raw, &d) != nil {
			continue
		}
		if room != nil && uid != "" {
			mu.Lock()
			room.seen[uid] = time.Now().UnixMilli()
			mu.Unlock()
		}
		switch d.T {
		case "join":
			uid = cut(d.UID, 40)
			if uid == "" {
				return
			}
			key := cut(d.Room, 80) + ":" + cut(fmt.Sprint(d.Start), 20)
			mu.Lock()
			room = rooms[key]
			if d.Watch {
				if room == nil {
					mu.Unlock()
					return
				}
				uid = "w:" + uid
				if old := room.conns[uid]; old != nil && old != ws {
					old.Close()
				}
				room.conns[uid] = ws
				mu.Unlock()
				continue
			}
			if room == nil {
				if len(rooms) >= maxRooms || d.Spec == nil {
					mu.Unlock()
					return
				}
				room = makeRoom(key, d.Spec)
			}
			if old := room.conns[uid]; old != nil && old != ws {
				old.Close()
			}
			room.conns[uid] = ws
			delete(room.gone, uid)
			delete(room.awayAt, uid)
			room.seen[uid] = time.Now().UnixMilli()
			room.emptyAt = 0
			if room.sim.HumanIndex(uid) < 0 {
				team := 0
				if truthy(d.Team) {
					team = 1
				}
				name := cut(d.Name, 30)
				if name == "" {
					name = "선수"
				}
				pos := ""
				if p, _ := d.Pos.(string); p == "GK" {
					pos = "GK"
				}
				room.sim.AddHuman(uid, team, name, d.Stats, pos)
				if _, ok := room.names[uid]; !ok {
					room.order = append(room.order, uid)
				}
				room.names[uid] = humanInfo{name, team}
			}
			idx := room.sim.HumanIndex(uid)
			mu.Unlock()
			b, _ := json.Marshal(map[string]any{"t": "welcome", "id": uid, "idx": idx})
			ws.Send(b)
		case "in":
			if room == nil {
				continue
			}
			mu.Lock()
			room.sim.SetHumanState(uid, HumanState{X: d.X, Z: d.Z, Vx: d.Vx, Vz: d.Vz, Yaw: d.Yaw, Pitch: d.Pitch, Sprint: d.Sprint, Tp: d.Tp, Jk: d.Jk})
			mu.Unlock()
		case "act":
			if room == nil || len(d.A) == 0 {
				continue
			}
			var a actJSON
			if json.Unmarshal(d.A, &a) != nil {
				continue
			}
			mu.Lock()
			room.sim.HumanAction(uid, Action{A: a.A, Type: a.Type, Power: a.Power, Curve: a.Curve, Yaw: a.Yaw, Pitch: a.Pitch, Side: a.Side, K: a.K})
			mu.Unlock()
		case "ping":
			b, _ := json.Marshal(map[string]any{"t": "pong", "c": d.C})
			ws.Send(b)
		}
	}
}

func cleanEvents(evs []Ev) []Ev {
	out := evs[:0]
	for _, e := range evs {
		ok := true
		for _, v := range e {
			if f, isF := v.(float64); isF && (math.IsNaN(f) || math.IsInf(f, 0)) {
				ok = false
				break
			}
		}
		if ok {
			out = append(out, e)
		}
	}
	return out
}

func loop() {
	last := time.Now()
	tk := time.NewTicker(time.Second / 120)
	for now := range tk.C {
		dt := math.Min(0.1, now.Sub(last).Seconds())
		last = now
		wall := now.UnixMilli()
		mu.Lock()
		for key, r := range rooms {
			if len(r.conns) == 0 {
				if wall-r.emptyAt > idleMS {
					delete(rooms, key)
				}
				continue
			}
			paused, pzName, pzLeft := false, "", int64(0)
			if r.sim.m.phase != "fulltime" && len(r.names) >= 2 {
				for u, h := range r.names {
					_, on := r.conns[u]
					_, wasGone := r.gone[u]
					if !on && !wasGone {
						continue
					}
					stale := !on || (r.seen[u] > 0 && wall-r.seen[u] > staleMS)
					if !stale {
						delete(r.awayAt, u)
						continue
					}
					if r.awayAt[u] == 0 {
						r.awayAt[u] = wall
					}
					left := graceMS - (wall - r.awayAt[u])
					if left <= 0 {
						delete(r.awayAt, u)
						delete(r.gone, u)
						if c := r.conns[u]; c != nil {
							c.Close()
							delete(r.conns, u)
						}
						r.sim.RemoveHuman(u)
						mates := 0
						for v, hv := range r.names {
							if _, ok := r.conns[v]; ok && v != u && hv.Team == h.Team {
								mates++
							}
						}
						if mates == 0 {
							r.sim.Forfeit(h.Team)
						}
						continue
					}
					if !paused || left < pzLeft {
						paused, pzName, pzLeft = true, h.Name, left
					}
				}
			} else {
				for u, t := range r.gone {
					if wall-t > graceMS {
						delete(r.gone, u)
						r.sim.RemoveHuman(u)
						r.forfeitCheck()
					}
				}
			}
			if paused {
				r.acc = 0
				r.pzAcc += dt
				if r.pzAcc >= 1.0/20 {
					r.pzAcc = 0
					list := make([]humanInfo, 0, len(r.conns))
					for _, u := range r.order {
						if _, ok := r.conns[u]; ok {
							list = append(list, r.names[u])
						}
					}
					msg, err := json.Marshal(map[string]any{"t": "s", "s": r.sim.Snapshot(), "ev": []Ev{}, "list": list, "pz": map[string]any{"name": pzName, "left": pzLeft}})
					if err == nil {
						for _, c := range r.conns {
							c.Send(msg)
						}
					}
				}
				continue
			}
			r.acc += dt
			n := 0
			for r.acc >= stepDT && n < 6 {
				r.sim.Step(stepDT)
				r.acc -= stepDT
				n++
				r.tick++
				if len(r.sim.events) > 0 {
					r.events = append(r.events, r.sim.events...)
					r.sim.events = r.sim.events[:0]
				}
				if r.tick%sendEvery == 0 {
					list := make([]humanInfo, 0, len(r.conns))
					for _, u := range r.order {
						if _, ok := r.conns[u]; ok {
							list = append(list, r.names[u])
						}
					}
					evs := r.events
					if evs == nil {
						evs = []Ev{}
					}
					msg, err := json.Marshal(map[string]any{"t": "s", "s": r.sim.Snapshot(), "ev": cleanEvents(evs), "list": list})
					r.events = nil
					if err != nil {
						log.Println("snapshot", err)
						continue
					}
					for _, c := range r.conns {
						c.Send(msg)
					}
				}
			}
			if n >= 6 {
				r.acc = 0
			}
		}
		mu.Unlock()
	}
}

func cors(w http.ResponseWriter) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}
	pub := "public"
	if _, err := os.Stat(pub); err != nil {
		pub = "../public"
	}
	files := http.FileServer(http.Dir(pub))
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		cors(w)
		switch {
		case r.Method == http.MethodOptions:
			w.WriteHeader(204)
		case r.URL.Path == "/ping":
			mu.Lock()
			n := len(rooms)
			mu.Unlock()
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Cache-Control", "no-store")
			fmt.Fprintf(w, `{"ok":true,"rooms":%d,"t":%d}`, n, time.Now().UnixMilli())
		case r.URL.Path == "/ws":
			ws, err := upgrade(w, r)
			if err != nil {
				http.Error(w, "bad request", 400)
				return
			}
			go handle(ws)
		case r.URL.Path == "/api/perf":
			w.WriteHeader(204)
		default:
			if strings.HasSuffix(r.URL.Path, ".glb") || strings.HasSuffix(r.URL.Path, ".hdr") || strings.HasSuffix(r.URL.Path, ".jpg") || strings.HasSuffix(r.URL.Path, ".png") {
				w.Header().Set("Cache-Control", "public, max-age=604800")
			} else {
				w.Header().Set("Cache-Control", "no-cache")
			}
			files.ServeHTTP(w, r)
		}
	})
	go loop()
	log.Println("game server :" + port)
	log.Fatal(http.ListenAndServe(":"+port, nil))
}
