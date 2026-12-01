package main

import (
	"math"
	"sort"
	"strconv"
)

const (
	HL      = 52.5
	HW      = 34.0
	GOAL_HW = 3.66
	GOAL_H  = 2.44
	GOAL_D  = 2.0
	BOX_D   = 16.5
	BOX_HW  = 20.16
	SIX_D   = 5.5
	PEN     = 11.0
	CIRCLE  = 9.15

	BALL_R    = 0.11
	KICK_LEAD = 0.1
	GRAV      = 9.81
	DRAG      = 0.0135
	MAGNUS    = 0.010
	PLAYER_R  = 0.5
)

var homeNames = []string{"김민채", "이강민", "손흥만", "황희천", "조규선", "정우연", "황인봄", "설영오", "김진서", "조현오", "오현교"}
var awayNames = []string{"Silva", "Moreau", "Ruiz", "Okafor", "Novak", "Berg", "Costa", "Lindt", "Duarte", "Kaine", "Ivanov"}

type formSlot struct {
	role string
	x, z float64
	num  int
}

var formation = []formSlot{
	{"GK", -50, 0, 1},
	{"DF", -35, -21, 2}, {"DF", -38, -7, 4}, {"DF", -38, 7, 5}, {"DF", -35, 21, 3},
	{"MF", -22, -14, 8}, {"MF", -25, 0, 6}, {"MF", -22, 14, 10},
	{"FW", -8, -20, 7}, {"FW", -4, 0, 9}, {"FW", -8, 20, 11},
}

type fslot struct {
	x, z float64
	role string
}

var forms = map[string][]fslot{
	"4-4-2":   {{-50, 0, "GK"}, {-35, -21, "DF"}, {-38, -7, "DF"}, {-38, 7, "DF"}, {-35, 21, "DF"}, {-24, -7, "MF"}, {-24, 7, "MF"}, {-21, 22, "MF"}, {-21, -22, "MF"}, {-5, -5, "FW"}, {-6, 6, "FW"}},
	"4-2-3-1": {{-50, 0, "GK"}, {-35, -21, "DF"}, {-38, -7, "DF"}, {-38, 7, "DF"}, {-35, 21, "DF"}, {-27, -7, "MF"}, {-27, 7, "MF"}, {-14, 0, "MF"}, {-12, -20, "FW"}, {-4, 0, "FW"}, {-12, 20, "FW"}},
	"3-5-2":   {{-50, 0, "GK"}, {-26, -26, "MF"}, {-38, -10, "DF"}, {-38, 10, "DF"}, {-26, 26, "MF"}, {-24, -10, "MF"}, {-40, 0, "DF"}, {-24, 10, "MF"}, {-14, 0, "MF"}, {-5, -6, "FW"}, {-5, 6, "FW"}},
	"5-3-2":   {{-50, 0, "GK"}, {-32, -25, "DF"}, {-39, -10, "DF"}, {-39, 10, "DF"}, {-32, 25, "DF"}, {-24, -12, "MF"}, {-40, 0, "DF"}, {-24, 12, "MF"}, {-22, 0, "MF"}, {-6, -6, "FW"}, {-6, 6, "FW"}},
}

type Tac struct {
	Att   int `json:"att"`
	Press int `json:"press"`
}

func cleanTac(t Tac) Tac {
	c := func(v int) int {
		if v < -1 {
			return -1
		}
		if v > 1 {
			return 1
		}
		return v
	}
	return Tac{c(t.Att), c(t.Press)}
}

type Offs struct {
	team int
	fl   []int
	t    float64
}

type SO struct {
	g, n [2]int
	turn int
	t    float64
}

var small = map[string]int{"3v3": 3, "5v5": 5, "7v7": 7}
var fieldOrder = []int{9, 6, 2, 3, 5, 7, 8, 10, 1, 4}

type Ev map[string]any

type Stats struct{ Pac, Sho, Pas, Dri, Def, Phy float64 }

type Mods struct{ speed, accel, shotPow, shotErr, passErr, ctrl, touch, tackle, drain float64 }

type Brain struct{ react, chase, ctrlR, keep, think, tackle, tackleCd float64 }

type MoveP struct{ acc, brake, turn, maxS float64 }

var moveHuman = MoveP{26, 22, 14, 8.4}
var moveAI = MoveP{20, 22, 9, 8.4}
var moveRef = MoveP{12, 14, 6, 6.5}

type PendKick struct {
	typ          string
	power, curve float64
	t            float64
}

type See struct{ x, z, vx, vz, t float64 }

type Player struct {
	i, k, team, num          int
	role                     string
	fx, fz                   float64
	name                     string
	x, z, vx, vz, yaw, pitch float64
	human                    string
	slideT                   float64
	slideWon                 bool
	downT, kickT             float64
	kickType                 int
	noCtrl, stamina          float64
	yellow                   int
	off, gone                bool
	celebrate, dive          float64
	diveSide                 float64
	holdT, think             float64
	tp                       int
	callT, tx, tz            float64
	sprint                   bool
	recvT, tackT, grabCd     float64
	stats, cardStats         *Stats
	mvAI                     *MoveP
	spdK                     float64
	pendKick                 *PendKick
	rushT                    float64
	timedK                   bool
	remote                   bool
	inT                      float64
	see                      *See
	seeT                     float64
	stx, stz                 float64
	hasST                    bool
	lastTouchT               float64
	trk, beaten              bool
	reactT, guess            float64
	pendingOff               bool
	br                       *Brain
	brS                      *Stats
	fat, runT, runX, runZ    float64
	skillT, fooled, pressT   float64
	jk                       bool
}

type Ball struct {
	x, y, z, vx, vy, vz, wx, wy, wz float64
	held, ctrl, lastTouch, lastTeam int
	inGoal                          bool
	netCool                         float64
}

type Ref struct {
	x, z, yaw, vx, vz float64
	card              int
	cardT             float64
	cardTarget        int
	point             int
	stx, stz          float64
	hasST             bool
}

type Line struct{ x, z, flag, vx float64 }

type SP struct {
	typ           string
	team          int
	x, z          float64
	taker         int
	wait, timeout float64
}

type Foul struct {
	off, vic int
	x, z     float64
	card     int
	team     int
	pen      bool
}

type GoalInfo struct {
	Team   int    `json:"team"`
	Name   string `json:"name"`
	Num    int    `json:"num"`
	Own    bool   `json:"own"`
	Minute int    `json:"minute"`
}

type Match struct {
	phase    string
	phaseT   float64
	score    [2]int
	clock    float64
	half     int
	kickTeam int
	sp       *SP
	lastGoal int
	msg      string
	goalInfo *GoalInfo
	foul     *Foul
	forfeit  int
	so       *SO
}

type Sim struct {
	rs           uint32
	halfSeconds  float64
	events       []Ev
	time         float64
	players      []*Player
	mode         string
	ball         *Ball
	ref          *Ref
	lines        []*Line
	m            *Match
	doubleTouchT float64
	lastTaker    int
	chaseKey     [2]int
	chaseSet     [2]bool
	chase        [2]*Player
	ko, offsOn   bool
	offs         *Offs
	subs         [2]int
	fatK         float64
	tac          [2]Tac
}

type Card struct {
	Name  string
	Stats map[string]any
}

type SimOpts struct {
	Seed        int64
	HalfSeconds float64
	Mode        string
	Squads      [2][]*Card
	Knockout    bool
	Forms       [2]string
	Tacs        [2]Tac
}

func clamp(v, a, b float64) float64 {
	if v < a {
		return a
	}
	if v > b {
		return b
	}
	return v
}
func hyp(x, z float64) float64     { return math.Hypot(x, z) }
func hyp3(x, y, z float64) float64 { return math.Sqrt(x*x + y*y + z*z) }
func sign(v float64) float64 {
	if v > 0 {
		return 1
	}
	if v < 0 {
		return -1
	}
	return 0
}
func orf(v, d float64) float64 {
	if v == 0 || math.IsNaN(v) {
		return d
	}
	return v
}
func angDiff(a, b float64) float64 {
	d := a - b
	for d > math.Pi {
		d -= 2 * math.Pi
	}
	for d < -math.Pi {
		d += 2 * math.Pi
	}
	return d
}
func atan2(y, x float64) float64 { return math.Atan2(y, x) }
func trunc14(s string) string {
	r := []rune(s)
	if len(r) > 14 {
		r = r[:14]
	}
	return string(r)
}

func (s *Sim) rand() float64 {
	i := int32(s.rs)
	i ^= i << 13
	s.rs = uint32(i)
	i = int32(s.rs)
	i ^= i >> 17
	i ^= i << 5
	s.rs = uint32(i)
	return float64(s.rs) / 4294967296
}

func cleanStats(st map[string]any) *Stats {
	if st == nil {
		return nil
	}
	g := func(k string) float64 {
		v, ok := st[k]
		var f float64
		switch t := v.(type) {
		case float64:
			f = t
		case string:
			x, err := strconv.ParseFloat(t, 64)
			if err != nil {
				return 70
			}
			f = x
		default:
			if !ok {
				return 70
			}
			return 70
		}
		if math.IsNaN(f) || math.IsInf(f, 0) {
			return 70
		}
		return math.Max(40, math.Min(99, math.Floor(f+0.5)))
	}
	return &Stats{g("pac"), g("sho"), g("pas"), g("dri"), g("def"), g("phy")}
}

func statMods(st *Stats) Mods {
	s := st
	if s == nil {
		s = &Stats{70, 70, 70, 70, 70, 70}
	}
	return Mods{
		speed:   1 + (s.Pac-70)*0.004,
		accel:   1 + (s.Pac-70)*0.005,
		shotPow: 1 + (s.Sho-70)*0.003,
		shotErr: math.Max(0.35, 1-(s.Sho-70)*0.012),
		passErr: math.Max(0.35, 1-(s.Pas-70)*0.012),
		ctrl:    (s.Dri - 70) * 0.005,
		touch:   math.Max(0.08, 0.2-(s.Dri-70)*0.003),
		tackle:  math.Max(0.2, math.Min(0.85, 0.5+(s.Def-70)*0.008)),
		drain:   math.Max(0.5, 1-(s.Phy-70)*0.01),
	}
}

func aiBrain(p *Player) *Brain {
	if p.br != nil && p.brS == p.stats {
		return p.br
	}
	s := p.stats
	if s == nil {
		s = &Stats{66, 66, 66, 66, 66, 66}
	}
	g := func(v float64) float64 { return (v - 70) / 30 }
	sm := statMods(s)
	ovr := (s.Pac + s.Sho + s.Pas + s.Dri + s.Def + s.Phy) / 6
	p.br = &Brain{
		react:    clamp(0.36-g(s.Def)*0.07-(ovr-70)*0.004, 0.16, 0.55),
		chase:    clamp(7.3+g(s.Pac)*1.1, 6.4, 8.4),
		ctrlR:    clamp(0.66+sm.ctrl, 0.55, 0.85),
		keep:     clamp(0.45-g(s.Dri)*0.22, 0.2, 0.65),
		think:    clamp(0.5-g(s.Pas)*0.16, 0.28, 0.7),
		tackle:   clamp(sm.tackle*0.82, 0.18, 0.7),
		tackleCd: clamp(0.95-g(s.Def)*0.3, 0.55, 1.35),
	}
	p.brS = p.stats
	return p.br
}

func setStats(p *Player, st map[string]any) {
	p.stats = cleanStats(st)
	if p.human == "" {
		p.cardStats = p.stats
	}
	applyStats(p)
}
func applyStats(p *Player) {
	if p.stats != nil {
		m := statMods(p.stats)
		p.mvAI = &MoveP{moveAI.acc * m.accel, moveAI.brake, moveAI.turn, moveAI.maxS * m.speed}
		p.spdK = m.speed
	} else {
		p.mvAI = nil
		p.spdK = 1
	}
}

func locomote(vx, vz *float64, tvx, tvz, dt float64, P MoveP) {
	cs, ts := hyp(*vx, *vz), hyp(tvx, tvz)
	if ts < 0.05 {
		dec := P.brake * dt
		if cs <= dec {
			*vx, *vz = 0, 0
		} else {
			*vx -= *vx / cs * dec
			*vz -= *vz / cs * dec
		}
		return
	}
	tx, tz := tvx/ts, tvz/ts
	if cs < 0.35 {
		ns := math.Min(ts, cs+P.acc*dt)
		*vx, *vz = tx*ns, tz*ns
		return
	}
	hx, hz := *vx/cs, *vz/cs
	cosA := hx*tx + hz*tz
	if cosA < -0.35 {
		ns := math.Max(0, cs-P.brake*dt)
		*vx, *vz = hx*ns, hz*ns
		return
	}
	ang := atan2(hx*tz-hz*tx, cosA)
	maxA := P.turn / (1 + cs*0.2) * dt
	r := ang
	if math.Abs(ang) > maxA {
		r = sign(ang) * maxA
	}
	c, sn := math.Cos(r), math.Sin(r)
	hx, hz = hx*c-hz*sn, hx*sn+hz*c
	want := ts * (0.55 + 0.45*math.Max(0, cosA))
	ns := cs
	if want > cs {
		ns = math.Min(want, cs+P.acc*(1-0.55*math.Min(1, cs/P.maxS))*dt)
	} else {
		ns = math.Max(want, cs-P.brake*dt)
	}
	*vx, *vz = hx*ns, hz*ns
}

func turnTo(yaw *float64, ty, dt, rate float64) {
	d := ty - *yaw
	for d > math.Pi {
		d -= 2 * math.Pi
	}
	for d < -math.Pi {
		d += 2 * math.Pi
	}
	m := rate * dt
	if math.Abs(d) < m {
		*yaw += d * math.Min(1, dt*12)
	} else {
		*yaw += sign(d) * m
	}
}

func arriveSpeed(dd, speed, brake float64) float64 {
	return math.Min(speed, math.Sqrt(2*brake*0.55*math.Max(0, dd-0.15)))
}

type pt struct{ x, z float64 }

func kickAim(players []*Player, b *Ball, p *Player, typ string, power float64, target *pt) (float64, float64, float64) {
	y, e, sp, _, _ := kickAim2(players, b, p, typ, power, target, 0)
	return y, e, sp
}

func kickAim2(players []*Player, b *Ball, p *Player, typ string, power float64, target *pt, curve float64) (float64, float64, float64, int, *pt) {
	var mates []*Player
	for _, q := range players {
		if q.team == p.team && !q.off && !q.gone && q != p {
			mates = append(mates, q)
		}
	}
	yaw, el, speed, tgt := p.yaw, 0.0, 10.0, target
	rcv := -1
	if (typ == "pass" || typ == "lob" || typ == "through" || typ == "driven" || typ == "lobthrough" || typ == "loft" || typ == "dthrough" || typ == "dlob" || typ == "hlob" || typ == "dlobthrough") && tgt == nil {
		var best *Player
		bs := 1e9
		for _, q := range mates {
			dx, dz := q.x-b.x, q.z-b.z
			d := hyp(dx, dz)
			if d < 3 || d > 55 {
				continue
			}
			a := math.Abs(angDiff(atan2(dx, dz), yaw))
			if a > 0.55 {
				continue
			}
			s := a*30 + d*0.4
			if s < bs {
				bs, best = s, q
			}
		}
		if best != nil {
			rcv = best.i
			if typ == "through" || typ == "lobthrough" || typ == "dthrough" || typ == "dlobthrough" {
				L := 5 + power*8
				tgt = &pt{clamp(best.x+math.Sin(yaw)*L, -HL+2, HL-2), clamp(best.z+math.Cos(yaw)*L, -HW+2, HW-2)}
			} else {
				tgt = &pt{best.x + best.vx*0.6, best.z + best.vz*0.6}
			}
		}
	}
	switch typ {
	case "driven":
		if tgt != nil {
			yaw = atan2(tgt.x-b.x, tgt.z-b.z)
			d := hyp(tgt.x-b.x, tgt.z-b.z)
			speed = clamp(8+d*0.78, 12, 30) * (0.9 + power*0.25)
		} else {
			speed = 14 + 15*power
		}
		el = 0.012
	case "lobthrough":
		el = 0.55
		if tgt != nil {
			yaw = atan2(tgt.x-b.x, tgt.z-b.z)
			d := hyp(tgt.x-b.x, tgt.z-b.z)
			speed = clamp(math.Sqrt(d*GRAV/math.Sin(2*el))*0.95, 8, 28)
		} else {
			speed = 10 + 14*power
		}
	case "loft":
		el = 0.24
		if tgt != nil {
			yaw = atan2(tgt.x-b.x, tgt.z-b.z)
			d := hyp(tgt.x-b.x, tgt.z-b.z)
			speed = clamp(math.Sqrt(d*GRAV/math.Sin(2*el))*0.9, 8, 26)
		} else {
			speed = 10 + 12*power
		}
	case "dthrough":
		if tgt != nil {
			yaw = atan2(tgt.x-b.x, tgt.z-b.z)
			d := hyp(tgt.x-b.x, tgt.z-b.z)
			speed = clamp(9+d*0.78, 12, 31) * (0.9 + power*0.25)
		} else {
			speed = 14 + 15*power
		}
		el = 0.012
	case "dlob", "hlob", "dlobthrough":
		el = 0.42
		if typ == "hlob" {
			el = 0.95
		}
		if tgt != nil {
			yaw = atan2(tgt.x-b.x, tgt.z-b.z)
			d := hyp(tgt.x-b.x, tgt.z-b.z)
			speed = clamp(math.Sqrt(d*GRAV/math.Sin(2*el))*0.95, 8, 30)
		} else {
			speed = 11 + 15*power
		}
	case "lowshot":
		speed = 14 + 20*power
		el = math.Min(0.03, p.pitch*0.5)
	case "chip":
		speed = 9 + 10*power
		el = clamp(0.6+p.pitch*0.25, 0.42, 0.85)
	case "through":
		if tgt != nil {
			yaw = atan2(tgt.x-b.x, tgt.z-b.z)
			d := hyp(tgt.x-b.x, tgt.z-b.z)
			speed = clamp(7+d*0.66, 9, 27) * (0.85 + power*0.3)
		} else {
			speed = 10 + 14*power
		}
		el = 0.03
	case "pass":
		if tgt != nil {
			yaw = atan2(tgt.x-b.x, tgt.z-b.z)
			d := hyp(tgt.x-b.x, tgt.z-b.z)
			speed = clamp(5+d*0.62, 7, 25) * (0.85 + power*0.3)
		} else {
			speed = 8 + 14*power
		}
		el = 0.03
	case "lob":
		if tgt != nil {
			yaw = atan2(tgt.x-b.x, tgt.z-b.z)
			d := hyp(tgt.x-b.x, tgt.z-b.z)
			el = 0.72
			speed = clamp(math.Sqrt(d*GRAV/math.Sin(2*el))*0.93, 8, 28)
		} else {
			el = 0.7
			speed = 10 + 15*power
		}
	case "shot":
		speed = 13 + 21*power
		el = clamp(p.pitch*0.9+0.05+power*0.06, -0.08, 0.75)
	case "header":
		speed = 7 + 9*power
		el = clamp(p.pitch*0.8, -0.5, 0.6)
	case "throw":
		if tgt == nil {
			var best *Player
			bs := 1e9
			for _, q := range mates {
				dx, dz := q.x-b.x, q.z-b.z
				a := math.Abs(angDiff(atan2(dx, dz), yaw))
				d := hyp(dx, dz)
				if a < 0.6 && d < 28 {
					s := a*20 + d
					if s < bs {
						bs, best = s, q
					}
				}
			}
			if best != nil {
				tgt = &pt{best.x, best.z}
			}
		}
		if tgt != nil {
			yaw = atan2(tgt.x-b.x, tgt.z-b.z)
		}
		speed = 8 + 7*power
		el = 0.32 + p.pitch*0.3
	}
	if p.human != "" && (typ == "shot" || typ == "chip" || typ == "lowshot") {
		sy := math.Sin(yaw)
		gx := -HL
		if sy >= 0 {
			gx = HL
		}
		dx := gx - b.x
		if math.Abs(dx) < 38 && math.Abs(sy) > 0.2 {
			zHit := b.z + dx*math.Cos(yaw)/sy
			if math.Abs(zHit) < GOAL_HW+7 {
				lim := GOAL_HW - 0.45
				zc := clamp(zHit, -lim, lim)
				k := 0.82
				if math.Abs(curve) > 1.05 {
					k = 0.35
				}
				yaw += angDiff(atan2(dx, zc-b.z), yaw) * k
				if typ == "shot" {
					d := hyp(dx, zc-b.z)
					capE := math.Atan2(GOAL_H-0.55, d) + GRAV*d/(2*speed*speed)
					el = math.Min(el, capE)
				}
			}
		}
	}
	return yaw, el, speed, rcv, tgt
}

type capsule struct {
	k                      string
	ax, ay, az, bx, by, bz float64
	r, e                   float64
}

func bodyParts(p *Player) []capsule {
	fx, fz := math.Sin(p.yaw), math.Cos(p.yaw)
	if p.downT > 0 {
		return []capsule{{"body", p.x - fx*0.9, 0.16, p.z - fz*0.9, p.x + fx*0.8, 0.16, p.z + fz*0.8, 0.18, 0.3}}
	}
	hx, hz := p.x+fx*0.03, p.z+fz*0.03
	c := []capsule{
		{"leg", p.x, 0.1, p.z, p.x, 0.85, p.z, 0.13, 0.42},
		{"chest", p.x, 0.95, p.z, p.x, 1.45, p.z, 0.19, 0.22},
		{"head", hx, 1.66, hz, hx, 1.66, hz, 0.12, 0.6},
	}
	if p.slideT > 0 {
		c = append(c, capsule{"leg", p.x + fx*0.15, 0.35, p.z + fz*0.15, p.x + fx*0.8, 0.1, p.z + fz*0.8, 0.1, 0.3})
	}
	return c
}

func capClosest(c capsule, x, y, z float64) (float64, float64, float64) {
	ex, ey, ez := c.bx-c.ax, c.by-c.ay, c.bz-c.az
	L := ex*ex + ey*ey + ez*ez
	t := 0.0
	if L > 1e-9 {
		t = clamp(((x-c.ax)*ex+(y-c.ay)*ey+(z-c.az)*ez)/L, 0, 1)
	}
	return c.ax + ex*t, c.ay + ey*t, c.az + ez*t
}

func contactReach(p *Player, b *Ball, header bool) bool {
	fx, fz := math.Sin(p.yaw), math.Cos(p.yaw)
	rx, rz := b.x-p.x, b.z-p.z
	ahead := rx*fx + rz*fz
	if header {
		hy, hx, hz := clamp(b.y, 1.66, 2.2), p.x+fx*0.12, p.z+fz*0.12
		d := hyp3(b.x-hx, b.y-hy, b.z-hz)
		return ahead > -0.2 && b.y > 1.25 && d < 0.12+BALL_R+0.3
	}
	if b.y > 1.25 {
		return false
	}
	footX, footZ := p.x+fx*0.35, p.z+fz*0.35
	reach := 0.72 - math.Max(0, b.y-0.45)*0.55
	return ahead > -0.25 && hyp(b.x-footX, b.z-footZ) < reach
}

func assistReach(p *Player, b *Ball, header bool) bool {
	if contactReach(p, b, header) {
		return true
	}
	rx, rz := b.x-p.x, b.z-p.z
	d := hyp(rx, rz)
	if d < 0.05 {
		return !header
	}
	cosA := (rx*math.Sin(p.yaw) + rz*math.Cos(p.yaw)) / d
	if header {
		return b.y > 1.1 && b.y < 2.7 && d < 1.3 && cosA > -0.2
	}
	return b.y < 1.15 && d < 1.6 && cosA > -0.18
}

func kickTypeNum(t string) int {
	switch t {
	case "pass", "through", "driven", "dthrough":
		return 1
	case "shot", "chip", "lowshot":
		return 2
	case "lob", "lobthrough", "loft", "dlob", "hlob", "dlobthrough":
		return 3
	case "header":
		return 4
	case "throw":
		return 5
	}
	return 1
}

func NewSim(o SimOpts) *Sim {
	s := &Sim{halfSeconds: o.HalfSeconds, lastTaker: -1}
	seed := o.Seed
	if seed == 0 {
		seed = 12345
	}
	s.rs = uint32(seed)
	if s.rs == 0 {
		s.rs = 1
	}
	if s.halfSeconds == 0 {
		s.halfSeconds = 240
	}
	for t := 0; t < 2; t++ {
		for k, f := range formation {
			nm := homeNames[k]
			if t == 1 {
				nm = awayNames[k]
			}
			s.players = append(s.players, &Player{i: len(s.players), k: k, team: t, num: f.num, role: f.role, fx: f.x, fz: f.z, name: nm,
				kickT: 9, stamina: 1, think: s.rand() * 0.3, callT: 9, recvT: 9, tackT: 9, spdK: 1})
		}
	}
	for t := 0; t < 2; t++ {
		sq := o.Squads[t]
		if sq == nil {
			continue
		}
		k := 0
		for _, p := range s.players {
			if p.team != t {
				continue
			}
			if k < len(sq) && sq[k] != nil {
				c := sq[k]
				if c.Name != "" {
					p.name = trunc14(c.Name)
				}
				setStats(p, c.Stats)
			}
			k++
		}
	}
	switch o.Mode {
	case "1v1":
		s.mode = "1v1"
	default:
		if _, ok := small[o.Mode]; ok {
			s.mode = o.Mode
		} else {
			s.mode = "11"
		}
	}
	if n, ok := small[s.mode]; ok {
		keep := map[int]bool{0: true}
		for _, k := range fieldOrder[:n-1] {
			keep[k] = true
		}
		for _, p := range s.players {
			if !keep[p.k] {
				p.gone, p.x, p.z = true, 0, -80
			}
		}
	}
	if s.mode == "1v1" {
		for _, p := range s.players {
			if p.role != "GK" && p.num != 9 {
				p.gone, p.x, p.z = true, 0, -80
			}
		}
	}
	s.ko, s.offsOn = o.Knockout, s.mode == "11"
	s.fatK = 0.018 / s.halfSeconds
	for t := 0; t < 2; t++ {
		s.tac[t] = cleanTac(o.Tacs[t])
		F, ok := forms[o.Forms[t]]
		if !ok || s.mode != "11" {
			continue
		}
		k := 0
		for _, p := range s.players {
			if p.team != t {
				continue
			}
			p.fx, p.fz, p.role = F[k].x, F[k].z, F[k].role
			k++
		}
	}
	s.ball = &Ball{y: BALL_R, held: -1, ctrl: -1, lastTouch: -1}
	s.ref = &Ref{x: -6, z: -10, cardTarget: -1}
	s.lines = []*Line{{x: 0, z: HW + 1.2}, {x: 0, z: -HW - 1.2}}
	s.m = &Match{phase: "kickoff", half: 1, lastGoal: -1, forfeit: -1}
	s.setupKickoff(0, true)
	return s
}

func (s *Sim) dir(team int) float64 {
	d := 1.0
	if team != 0 {
		d = -1
	}
	if s.m.half%2 == 0 {
		d = -d
	}
	return d
}
func (s *Sim) emit(e Ev) { s.events = append(s.events, e) }

func (s *Sim) offLine(team int) float64 {
	d := s.dir(team)
	xs := []float64{}
	for _, q := range s.players {
		if q.team != team && s.active(q) {
			xs = append(xs, q.x*d)
		}
	}
	sort.Sort(sort.Reverse(sort.Float64Slice(xs)))
	v := 0.0
	if len(xs) > 1 {
		v = xs[1]
	}
	return math.Max(v, 0)
}

func (s *Sim) markOffside(p *Player) {
	if !s.offsOn {
		return
	}
	d := s.dir(p.team)
	line := math.Max(s.offLine(p.team), s.ball.x*d)
	fl := []int{}
	for _, q := range s.players {
		if q.team == p.team && q != p && s.active(q) && q.x*d > line+0.2 {
			fl = append(fl, q.i)
		}
	}
	if len(fl) > 0 {
		s.offs = &Offs{p.team, fl, s.time}
	} else {
		s.offs = nil
	}
}

func (s *Sim) offTouch(p *Player) bool {
	o := s.offs
	if o == nil {
		return false
	}
	s.offs = nil
	in := false
	for _, i := range o.fl {
		if i == p.i {
			in = true
		}
	}
	if p.team != o.team || !in || s.time-o.t > 7 || s.m.phase != "play" {
		return false
	}
	s.emit(Ev{"type": "whistle", "n": 1})
	s.emit(Ev{"type": "offside", "p": p.i, "team": p.team})
	s.setPiece("freekick", 1-p.team, clamp(p.x, -HL+1, HL-1), clamp(p.z, -HW+1, HW-1))
	s.m.msg = "오프사이드"
	li := 1
	if p.x > 0 {
		li = 0
	}
	s.lines[li].flag = 2.5
	return true
}

func (s *Sim) skill(p *Player, k int, side float64) bool {
	b := s.ball
	if s.m.phase != "play" || b.ctrl != p.i || p.skillT > 0 || p.downT > 0 {
		return false
	}
	fx, fz := s.face(p)
	rx, rz := -math.Cos(p.yaw)*side, math.Sin(p.yaw)*side
	p.skillT = 0.55
	switch k {
	case 2:
		b.vx, b.vz = -fx*3.2+p.vx*0.2, -fz*3.2+p.vz*0.2
	case 3:
		b.vx, b.vz = rx*3.4+fx*1.4, rz*3.4+fz*1.4
	case 4:
		b.vx, b.vz = fx*6.5+p.vx*0.3, fz*6.5+p.vz*0.3
	case 5:
		b.vx, b.vz = 0, 0
		b.x, b.z = p.x+fx*0.45, p.z+fz*0.45
		p.skillT = 0.3
	case 7:
		b.vx, b.vz, b.vy = fx*4.2+p.vx*0.3, fz*4.2+p.vz*0.3, 5.2
		b.y = math.Max(b.y, 0.3)
		p.skillT = 0.8
	case 8:
		b.vx, b.vz = rx*3.0+fx*2.0, rz*3.0+fz*2.0
	case 9:
		b.vx, b.vz = rx*1.8+p.vx*0.2, rz*1.8+p.vz*0.2
	case 10:
		b.vx, b.vz = -fx*2.2+rx*1.2, -fz*2.2+rz*1.2
	case 11:
		b.vx, b.vz = rx*4.2+fx*0.6, rz*4.2+fz*0.6
	case 12:
		b.vx, b.vz, b.vy = fx*1.0+p.vx*0.3, fz*1.0+p.vz*0.3, 3.8
		b.y = math.Max(b.y, 0.25)
		p.skillT = 0.7
	case 13:
		b.vx, b.vz = rx*2.6+fx*0.8, rz*2.6+fz*0.8
		p.skillT = 0.4
	case 14:
		b.vx, b.vz, b.vy = fx*5.5+p.vx*0.2, fz*5.5+p.vz*0.2, 2.2
		b.y = math.Max(b.y, 0.2)
		p.skillT = 0.6
	case 15:
		b.vx, b.vz = -fx*1.6+rx*2.4, -fz*1.6+rz*2.4
	case 16:
		b.vx, b.vz = fx*7.5+p.vx*0.2, fz*7.5+p.vz*0.2
		p.skillT = 0.6
	case 17:
		b.vx, b.vz = -rx*2.0+fx*1.5, -rz*2.0+fz*1.5
	case 18:
		b.vx, b.vz, b.vy = rx*3.8+fx*1.2, rz*3.8+fz*1.2, 2.6
		b.y = math.Max(b.y, 0.2)
		p.skillT = 0.65
	case 19:
		b.vx, b.vz = fx*7.5+p.vx*0.3, fz*7.5+p.vz*0.3
		p.skillT = 0.6
	case 20:
		b.vx, b.vz = -rx*1.4+fx*0.6, -rz*1.4+fz*0.6
	}
	fr, fd := 0.45, 4.5
	if k == 1 || k == 6 || k == 17 || k == 20 {
		fr = 0.8
	} else if k == 7 || k == 16 {
		fr = 0.6
	}
	if k == 6 || k == 20 {
		fd = 7
	}
	for _, q := range s.players {
		if q.team != p.team && s.active(q) && q.human == "" && hyp(q.x-p.x, q.z-p.z) < fd {
			q.fooled = fr
		}
	}
	s.emit(Ev{"type": "skill", "p": p.i, "k": k})
	return true
}

func (s *Sim) mateRun(p *Player, support bool) bool {
	d := s.dir(p.team)
	var best *Player
	bs := 1e9
	for _, q := range s.players {
		if q.team != p.team || q == p || q.human != "" || q.role == "GK" || !s.active(q) || q.downT > 0 {
			continue
		}
		dd := hyp(q.x-p.x, q.z-p.z)
		sc := dd
		if !support {
			sc = dd - (q.x-p.x)*d*1.5
			if q.role == "DF" {
				sc += 20
			}
		}
		if sc < bs {
			bs, best = sc, q
		}
	}
	if best == nil {
		return false
	}
	if support {
		sd := -1.0
		if best.z > p.z {
			sd = 1
		}
		best.runX = clamp(p.x+d*2, -HL+2, HL-2)
		best.runZ = clamp(p.z+sd*7, -HW+2, HW-2)
	} else {
		best.runX = clamp(best.x+d*16, -HL+4, HL-4)
		best.runZ = clamp(best.z*0.7, -HW+3, HW-3)
	}
	best.runT = 2.4
	s.emit(Ev{"type": "run", "p": best.i})
	return true
}

func (s *Sim) helper(team int) *Player {
	on := false
	for _, q := range s.players {
		if q.team == team && q.human != "" && q.pressT > 0 {
			on = true
		}
	}
	if !on {
		return nil
	}
	b, c := s.ball, s.chaserOf(team)
	var best *Player
	bd := 1e9
	for _, q := range s.players {
		if q.team != team || !s.active(q) || q.human != "" || q.role == "GK" || q == c || q.downT > 0 {
			continue
		}
		d := hyp(b.x-q.x, b.z-q.z)
		if d < bd {
			bd, best = d, q
		}
	}
	return best
}

func (s *Sim) soDecided() bool {
	so := s.m.so
	g0, g1, n0, n1 := so.g[0], so.g[1], so.n[0], so.n[1]
	if !(n0 >= 5 && n1 >= 5) {
		return g0 > g1+(5-n1) || g1 > g0+(5-n0)
	}
	return n0 == n1 && g0 != g1
}

func (s *Sim) startShootout() {
	s.m.so = &SO{}
	s.emit(Ev{"type": "whistle", "n": 2})
	s.emit(Ev{"type": "shootout"})
	s.soNext()
}

func (s *Sim) soNext() {
	m, so := s.m, s.m.so
	if s.soDecided() {
		m.phase, m.phaseT = "fulltime", 0
		m.msg = "승부차기 " + strconv.Itoa(so.g[0]) + " : " + strconv.Itoa(so.g[1])
		s.emit(Ev{"type": "whistle", "n": 3})
		s.emit(Ev{"type": "fulltime", "pens": []int{so.g[0], so.g[1]}})
		return
	}
	team := so.turn
	d := s.dir(team)
	x := d * (HL - PEN)
	list := s.teamPlayers(team)
	order := []*Player{}
	for _, p := range list {
		if p.human != "" {
			order = append(order, p)
		}
	}
	if len(order) == 0 {
		for _, k := range []int{9, 10, 8, 7, 5, 6, 1, 4, 2, 3, 0} {
			for _, p := range list {
				if p.k == k {
					order = append(order, p)
					break
				}
			}
		}
	}
	taker := order[so.n[team]%len(order)]
	s.setPiece("penalty", team, x, 0)
	m.msg = "승부차기"
	m.sp.taker = taker.i
	m.sp.timeout = 14
	if taker.human != "" {
		m.sp.timeout = 25
	}
	so.t = 0
	for _, p := range s.players {
		if !s.active(p) {
			continue
		}
		if p == taker {
			p.x, p.z, p.vx, p.vz = x-d*1.3, 0, 0, 0
			if d > 0 {
				p.yaw = math.Pi / 2
			} else {
				p.yaw = -math.Pi / 2
			}
			p.tp++
			continue
		}
		if p.role == "GK" && p.team != team {
			continue
		}
		zs := -1.0
		if p.team != 0 {
			zs = 1
		}
		cx, cz := (float64(p.k%6)-2.5)*1.6, zs*(2+math.Floor(float64(p.k)/6)*1.6)
		p.x, p.z, p.tx, p.tz, p.vx, p.vz = cx, cz, cx, cz, 0, 0
		p.tp++
	}
}

func (s *Sim) soResult(goal bool) {
	m, so := s.m, s.m.so
	t := so.turn
	if goal {
		so.g[t]++
	}
	so.n[t]++
	so.turn = 1 - t
	so.t = 0
	m.phase, m.phaseT = "goal", 0
	m.msg = "실축"
	if goal {
		m.msg = "성공!"
	}
	s.ball.ctrl = -1
	s.emit(Ev{"type": "pen", "team": t, "goal": goal, "g": []int{so.g[0], so.g[1]}, "n": []int{so.n[0], so.n[1]}})
}
func (s *Sim) active(p *Player) bool             { return !p.off && !p.gone }
func (s *Sim) face(p *Player) (float64, float64) { return math.Sin(p.yaw), math.Cos(p.yaw) }
func (s *Sim) teamPlayers(t int) []*Player {
	var o []*Player
	for _, p := range s.players {
		if p.team == t && s.active(p) {
			o = append(o, p)
		}
	}
	return o
}

func (s *Sim) AddHuman(id string, team int, name string, stats map[string]any, pos string) int {
	order := []string{"FW", "MF", "DF", "GK"}
	if pos == "GK" {
		order = []string{"GK", "FW", "MF", "DF"}
	}
	var cand *Player
	for _, r := range order {
		for _, p := range s.players {
			if p.team == team && p.role == r && p.human == "" && s.active(p) && (r != "FW" || p.num == 9) {
				cand = p
				break
			}
		}
		if cand == nil {
			for _, p := range s.players {
				if p.team == team && p.role == r && p.human == "" && s.active(p) {
					cand = p
					break
				}
			}
		}
		if cand != nil {
			break
		}
	}
	if cand == nil {
		return -1
	}
	cand.human = id
	if name != "" {
		cand.name = trunc14(name)
	}
	setStats(cand, stats)
	return cand.i
}

func (s *Sim) RemoveHuman(id string) {
	for _, p := range s.players {
		if p.human == id {
			p.human = ""
			p.stats = p.cardStats
			applyStats(p)
		}
	}
}

func (s *Sim) HumanIndex(id string) int {
	for _, p := range s.players {
		if p.human == id && id != "" {
			return p.i
		}
	}
	return -1
}

type HumanState struct {
	X, Z, Vx, Vz, Yaw, Pitch *float64
	Sprint                   bool
	Tp                       *int
	Jk                       bool
}

func finite(f *float64) bool { return f != nil && !math.IsNaN(*f) && !math.IsInf(*f, 0) }
func fv(f *float64) float64 {
	if !finite(f) {
		return 0
	}
	return *f
}

func (s *Sim) SetHumanState(id string, st HumanState) {
	i := s.HumanIndex(id)
	if i < 0 {
		return
	}
	p := s.players[i]
	if p.off || p.slideT > 0 {
		return
	}
	if !finite(st.X) || !finite(st.Z) {
		return
	}
	if st.Tp != nil && *st.Tp != p.tp {
		return
	}
	p.z = clamp(*st.Z, -HW-2.6, HW+2.6)
	{
		L := HL + 2.6
		if math.Abs(p.z) < 5.5 {
			L = HL + 4.5
		}
		p.x = clamp(*st.X, -L, L)
	}
	p.remote = true
	p.inT = s.time
	p.vx = clamp(fv(st.Vx), -10, 10)
	p.vz = clamp(fv(st.Vz), -10, 10)
	p.yaw = fv(st.Yaw)
	p.pitch = clamp(fv(st.Pitch), -1.4, 1.4)
	p.sprint = st.Sprint
	p.jk = st.Jk
}

type Action struct {
	A     string
	Type  string
	Power float64
	Curve float64
	Yaw   *float64
	Pitch *float64
	Side  float64
	K     int
}

func (s *Sim) HumanAction(id string, a Action) bool {
	i := s.HumanIndex(id)
	if a.A == "dive" {
		if i < 0 {
			return false
		}
		pp := s.players[i]
		if pp.role != "GK" || pp.dive > 0 || pp.downT > 0 || s.ball.held == pp.i {
			return false
		}
		y := pp.yaw
		sx, sz := -math.Cos(y)*a.Side, math.Sin(y)*a.Side
		pp.dive = 0.9
		pp.diveSide = sign(sz)
		if pp.diveSide == 0 {
			pp.diveSide = a.Side
		}
		pp.vx, pp.vz = sx*6.5, sz*6.5
		return true
	}
	if i < 0 {
		return false
	}
	p := s.players[i]
	if p.off || p.downT > 0 {
		return false
	}
	switch a.A {
	case "kick":
		if finite(a.Yaw) {
			p.yaw = *a.Yaw
		}
		if finite(a.Pitch) {
			p.pitch = *a.Pitch
		}
		typ := a.Type
		power := clamp(orf(a.Power, 0.5), 0, 1)
		curve := clamp(a.Curve, -1.6, 1.6)
		if s.m.phase == "play" && s.ball.held != p.i && typ != "throw" && p.pendKick == nil {
			b := s.ball
			header := typ == "header" || b.y > 1.25
			if p.noCtrl > 0 || b.held >= 0 || !s.canReach(p, header) {
				return false
			}
			p.pendKick = &PendKick{typ, power, curve, KICK_LEAD + 0.07}
			p.kickT = 0
			if header {
				p.kickType = 4
			} else {
				p.kickType = kickTypeNum(typ)
			}
			return true
		}
		return s.kick(p, typ, power, curve, nil, false)
	case "slide":
		return s.startSlide(p)
	case "tackle":
		return s.standTackle(p)
	case "call":
		p.callT = 0
		return true
	case "press":
		p.pressT = 0.6
		return true
	case "retype":
		k := p.pendKick
		if k == nil {
			return false
		}
		if a.Type == "timed" {
			p.timedK = true
			return true
		}
		ok := map[string]string{"pass": "loft", "through": "lobthrough", "dthrough": "dlobthrough", "lob": "driven", "dlob": "driven"}[k.typ]
		if ok != "" && ok == a.Type {
			k.typ = a.Type
			return true
		}
		return false
	case "letrun":
		p.noCtrl = math.Max(p.noCtrl, 0.45)
		return true
	case "rush":
		for _, q := range s.players {
			if q.team == p.team && q.role == "GK" && q.human == "" && s.active(q) {
				q.rushT = 0.5
				return true
			}
		}
		return false
	case "run", "support":
		return s.mateRun(p, a.A == "support")
	case "skill":
		sd := 1.0
		if a.Side < 0 {
			sd = -1
		}
		return s.skill(p, a.K, sd)
	}
	return false
}

func (s *Sim) setupKickoff(team int, teleport bool) {
	s.m.phase, s.m.phaseT, s.m.kickTeam = "kickoff", 0, team
	s.offs = nil
	b := s.ball
	b.x, b.y, b.z, b.vx, b.vy, b.vz, b.wx, b.wy, b.wz = 0, BALL_R, 0, 0, 0, 0, 0, 0, 0
	b.held, b.ctrl, b.inGoal = -1, -1, false
	s.m.sp = &SP{typ: "kickoff", team: team, taker: -1, wait: 2.5, timeout: 12}
	for _, p := range s.players {
		if !s.active(p) {
			continue
		}
		d := s.dir(p.team)
		fx := math.Min(p.fx*0.95, -1.5)
		fz := p.fz
		if p.team != team && hyp(fx, fz) < CIRCLE+0.5 {
			k := (CIRCLE + 1) / math.Max(0.1, hyp(fx, fz))
			fx *= k
			fz *= k
		}
		p.tx, p.tz = fx*d, fz
		if teleport || (p.human != "" && math.Abs(p.x*d) > 0 && p.x*d > -0.5) {
			p.x, p.z, p.vx, p.vz = p.tx, p.tz, 0, 0
			if d > 0 {
				p.yaw = math.Pi / 2
			} else {
				p.yaw = -math.Pi / 2
			}
			p.tp++
		}
		p.slideT, p.downT, p.dive, p.celebrate = 0, 0, 0, 0
	}
	var fws []*Player
	for _, p := range s.players {
		if p.team == team && s.active(p) && p.role == "FW" {
			fws = append(fws, p)
		}
	}
	var c *Player
	for _, p := range fws {
		if p.num == 9 {
			c = p
			break
		}
	}
	if c == nil && len(fws) > 0 {
		c = fws[0]
	}
	if c == nil {
		tp := s.teamPlayers(team)
		if len(tp) > 1 {
			c = tp[1]
		} else if len(tp) > 0 {
			c = tp[0]
		}
	}
	var taker *Player
	for _, p := range s.players {
		if p.team == team && p.human != "" && s.active(p) {
			taker = p
			break
		}
	}
	if taker == nil {
		taker = c
	}
	if taker == nil {
		return
	}
	d := s.dir(team)
	taker.tx, taker.tz = -0.6*d, 0.2
	if teleport || taker.human != "" {
		taker.x, taker.z = taker.tx, taker.tz
		if d > 0 {
			taker.yaw = math.Pi / 2
		} else {
			taker.yaw = -math.Pi / 2
		}
		taker.tp++
	}
	s.m.sp.taker = taker.i
}

func nearestTo(list []*Player, x, z float64) *Player {
	var best *Player
	bd := math.Inf(1)
	for _, p := range list {
		d := hyp(p.x-x, p.z-z)
		if d < bd {
			bd, best = d, p
		}
	}
	return best
}

func (s *Sim) setPiece(typ string, team int, x, z float64) {
	b := s.ball
	s.m.phase, s.m.phaseT = "setpiece", 0
	s.offs = nil
	y := BALL_R
	if typ == "throw" {
		y = 2.0
	}
	b.x, b.y, b.z, b.vx, b.vy, b.vz, b.wx, b.wy, b.wz = x, y, z, 0, 0, 0, 0, 0, 0
	b.held, b.ctrl, b.inGoal = -1, -1, false
	var cands []*Player
	for _, p := range s.teamPlayers(team) {
		if typ == "goalkick" || p.role != "GK" {
			cands = append(cands, p)
		}
	}
	var taker *Player
	if typ == "goalkick" {
		for _, p := range cands {
			if p.role == "GK" {
				taker = p
				break
			}
		}
	}
	var humans, ais []*Player
	for _, p := range cands {
		if p.human != "" && p.downT <= 0 {
			humans = append(humans, p)
		}
		if p.human == "" {
			ais = append(ais, p)
		}
	}
	if taker == nil {
		h := nearestTo(humans, x, z)
		if h != nil && hyp(h.x-x, h.z-z) < 25 {
			taker = h
		}
	}
	if taker == nil {
		taker = nearestTo(ais, x, z)
		if taker == nil && len(cands) > 0 {
			taker = cands[0]
		}
	}
	tk := -1
	if taker != nil {
		tk = taker.i
	}
	wait := 2.2
	if typ == "penalty" {
		wait = 3.5
	}
	timeout := 14.0
	if taker != nil && taker.human != "" && typ != "throw" {
		timeout = 35
	}
	s.m.sp = &SP{typ: typ, team: team, x: x, z: z, taker: tk, wait: wait, timeout: timeout}
	s.m.msg = map[string]string{"throw": "스로인", "corner": "코너킥", "goalkick": "골킥", "freekick": "프리킥", "penalty": "페널티킥!"}[typ]
	if typ == "throw" && taker != nil && taker.human != "" {
		sz := sign(z)
		if sz == 0 {
			sz = 1
		}
		taker.x, taker.z, taker.vx, taker.vz = x, sz*(HW+0.55), 0, 0
		if sz > 0 {
			taker.yaw = math.Pi
		} else {
			taker.yaw = 0
		}
		taker.tp++
	}
	if typ == "throw" || typ == "corner" || typ == "goalkick" {
		li := 1
		if z > 0 {
			li = 0
		}
		if typ != "goalkick" {
			s.lines[li].flag = 2
		} else {
			li = 1
			if x > 0 {
				li = 0
			}
			s.lines[li].flag = 1.5
		}
	}
	if typ == "penalty" && taker != nil {
		gx := sign(x) * HL
		for _, p := range s.players {
			if !s.active(p) {
				continue
			}
			if p.role == "GK" && p.team != team {
				p.tx, p.tz = gx-sign(gx)*0.3, 0
				p.x, p.z = p.tx, p.tz
				continue
			}
			if p.human != "" && p.i != taker.i && math.Abs(p.x) > HL-BOX_D && math.Abs(p.z) < BOX_HW+1 {
				p.x, p.z = p.tx, p.tz
				p.tp++
			}
			if p.i == taker.i {
				continue
			}
			p.tx = sign(gx) * (HL - BOX_D - 2 - s.rand()*6)
			p.tz = (s.rand() - 0.5) * 30
			if p.role == "GK" {
				p.tx, p.tz = -gx*0.9, 0
			}
		}
	}
	s.emit(Ev{"type": "whistle", "n": 1})
}

func (s *Sim) canReach(p *Player, header bool) bool {
	b := s.ball
	d := hyp(b.x-p.x, b.z-p.z)
	if b.held == p.i {
		return true
	}
	if b.ctrl == p.i && !header && d < 1.1 && b.y < 0.6 {
		return true
	}
	if p.human != "" {
		return assistReach(p, b, header)
	}
	return contactReach(p, b, header)
}

func (s *Sim) kick(p *Player, typ string, power, curve float64, target *pt, late bool) bool {
	b, m := s.ball, s.m
	if p.noCtrl > 0 && b.held != p.i {
		return false
	}
	if b.held >= 0 && b.held != p.i {
		return false
	}
	sp := m.sp
	inSet := m.phase == "setpiece" || m.phase == "kickoff"
	if inSet && (sp == nil || sp.taker != p.i || m.phaseT < 0.6) {
		return false
	}
	if m.phase == "goal" || m.phase == "foul" || m.phase == "halftime" || m.phase == "fulltime" {
		return false
	}
	if inSet && sp.typ == "throw" {
		typ = "throw"
	}
	header := typ == "header" || (typ != "throw" && b.y > 1.25)
	if header {
		typ = "header"
	}
	lateR := 1.25
	if p.human != "" {
		lateR = 1.8
	}
	lateOK := late && hyp(b.x-p.x, b.z-p.z) < lateR && ((header && b.y > 1.1) || (!header && b.y < 1.3))
	if !s.canReach(p, header) && !(inSet && hyp(b.x-p.x, b.z-p.z) < 2.2) && !lateOK {
		return false
	}
	if !inSet && s.offTouch(p) {
		return false
	}
	if p.human != "" && !inSet && b.held != p.i && !contactReach(p, b, header) {
		fx0, fz0 := math.Sin(p.yaw), math.Cos(p.yaw)
		if header {
			b.x, b.z = p.x+fx0*0.3, p.z+fz0*0.3
			b.y = math.Max(1.6, math.Min(2.2, b.y))
		} else {
			b.x, b.z = p.x+fx0*0.55, p.z+fz0*0.55
			b.y = math.Max(BALL_R, math.Min(b.y, 0.6))
		}
	}
	fdx, fdz := math.Sin(p.yaw), math.Cos(p.yaw)
	sprintErr := 1.0
	if p.sprint {
		sprintErr = 1.6
	}
	yaw, el, speed, rcv, tgt := kickAim2(s.players, b, p, typ, power, target, curve)
	if (typ == "through" || typ == "lobthrough" || typ == "dthrough" || typ == "dlobthrough") && rcv >= 0 && tgt != nil {
		if q := s.players[rcv]; q.human == "" {
			q.runT, q.runX, q.runZ = 2.6, tgt.x, tgt.z
		}
	}
	if typ == "throw" {
		b.y = 2.0
	}
	var sm *Mods
	if p.stats != nil {
		mm := statMods(p.stats)
		sm = &mm
	}
	if sm != nil && (typ == "shot" || typ == "lowshot") {
		speed *= sm.shotPow
	}
	tm := 1.0
	if p.timedK {
		tm = 0.45
	}
	p.timedK = false
	fin := typ == "shot" && math.Abs(curve) > 1.05
	if fin {
		speed *= 0.84
		el += 0.035
	}
	k1 := 0.5
	if typ == "shot" || typ == "lowshot" {
		k1 = 1
		if fin {
			k1 = 0.55
		}
	}
	k2 := 1.0
	if sm != nil {
		if typ == "shot" || typ == "header" {
			k2 = sm.shotErr
		} else {
			k2 = sm.passErr
		}
	}
	err := tm * (0.012 + 0.05*power*power) * sprintErr * k1 * k2
	yaw += (s.rand() - 0.5) * 2 * err
	el += (s.rand() - 0.5) * err
	ch := math.Cos(el)
	b.vx, b.vz, b.vy = math.Sin(yaw)*ch*speed, math.Cos(yaw)*ch*speed, math.Sin(el)*speed
	if typ == "shot" {
		b.wy = curve * 14
	} else {
		b.wy = curve * 8
	}
	sideX, sideZ := math.Cos(yaw), -math.Sin(yaw)
	back := 0.0
	if typ == "lob" || typ == "lobthrough" || typ == "chip" || typ == "hlob" || typ == "loft" {
		back = -9
	} else if typ == "dlob" || typ == "dlobthrough" {
		back = -5
	} else if typ == "shot" || typ == "lowshot" {
		back = -2
	}
	b.wx, b.wz = sideX*back, sideZ*back
	if b.held == p.i {
		b.held = -1
		b.x, b.z = p.x+fdx*0.5, p.z+fdz*0.5
		if typ == "throw" {
			b.y = 2
		} else {
			b.y = 1.0
		}
	}
	if b.y < BALL_R {
		b.y = BALL_R
	}
	b.ctrl, b.lastTouch, b.lastTeam = -1, p.i, p.team
	p.noCtrl = 0.32
	if late {
		p.kickT = KICK_LEAD
	} else {
		p.kickT = 0
	}
	p.kickType = kickTypeNum(typ)
	p.holdT = 0
	s.emit(Ev{"type": "kick", "k": typ, "power": speed / 34, "x": b.x, "y": b.y, "z": b.z, "p": p.i, "c": curve})
	spType := ""
	if inSet {
		spType = sp.typ
		m.phase, m.phaseT, m.msg = "play", 0, ""
		s.lastTaker = p.i
		s.doubleTouchT = 0.8
	}
	if typ != "throw" && spType != "corner" && spType != "goalkick" && spType != "throw" && m.so == nil {
		s.markOffside(p)
	} else {
		s.offs = nil
	}
	return true
}

func (s *Sim) startSlide(p *Player) bool {
	if p.slideT > 0 || p.downT > 0 || p.role == "GK" || s.m.phase != "play" {
		return false
	}
	sp := math.Max(hyp(p.vx, p.vz), 4)
	fx, fz := s.face(p)
	p.vx, p.vz = fx*(sp+2.0), fz*(sp+2.0)
	p.slideT, p.slideWon, p.tackT = 0.5, false, 0
	p.stamina = math.Max(0, p.stamina-0.06)
	s.emit(Ev{"type": "slide", "p": p.i})
	return true
}

func (s *Sim) standTackle(p *Player) bool {
	if p.downT > 0 || s.m.phase != "play" {
		return false
	}
	b := s.ball
	if b.ctrl < 0 {
		return false
	}
	c := s.players[b.ctrl]
	if c.team == p.team || hyp(c.x-p.x, c.z-p.z) > 1.8 {
		return false
	}
	r := s.rand()
	p.tackT = 0
	var pr float64
	if p.human != "" {
		pr = 0.5
		if p.stats != nil {
			pr = statMods(p.stats).tackle
		}
	} else {
		pr = aiBrain(p).tackle
		if c.human != "" {
			pr *= 0.72
		}
	}
	if r < pr {
		b.vx = (p.x-c.x)*2 + (s.rand()-0.5)*4
		b.vz = (p.z-c.z)*2 + (s.rand()-0.5)*4
		b.ctrl = -1
		c.noCtrl = 0.6
		c.vx *= 0.55
		c.vz *= 0.55
		b.lastTouch, b.lastTeam = p.i, p.team
		s.emit(Ev{"type": "tackle", "p": p.i})
	} else if r > 0.88 {
		s.foul(p, c, 0.25)
	}
	p.noCtrl = 0.25
	return true
}

func (s *Sim) Forfeit(left int) {
	m := s.m
	if m.phase == "fulltime" {
		return
	}
	w := 1 - left
	if m.score[left]+3 > m.score[w] {
		m.score[w] = m.score[left] + 3
	}
	m.phase, m.phaseT, m.forfeit, m.msg = "fulltime", 0, left, "기권승"
	s.emit(Ev{"type": "whistle", "n": 3})
	s.emit(Ev{"type": "fulltime"})
	s.emit(Ev{"type": "forfeit", "team": left})
}

func (s *Sim) trip(vic, by *Player, sev float64) {
	if vic.downT > 0 || vic.off {
		return
	}
	ox, oz := vic.x-by.x, vic.z-by.z
	ol := orf(hyp(ox, oz), 1)
	push := 2 + sev*3
	vic.vx = vic.vx*0.6 + ox/ol*push
	vic.vz = vic.vz*0.6 + oz/ol*push
	if hyp(vic.vx, vic.vz) > 1 {
		vic.yaw = atan2(vic.vx, vic.vz)
	}
	vic.downT = 1.3 + sev
	if s.ball.ctrl == vic.i {
		s.ball.ctrl = -1
	}
	if s.ball.held == vic.i {
		s.ball.held = -1
		s.ball.vy = 1.5
	}
}

func (s *Sim) foul(off, vic *Player, sev float64) {
	if s.m.phase != "play" {
		return
	}
	ox, oz := vic.x-off.x, vic.z-off.z
	ol := orf(hyp(ox, oz), 1)
	push := 2 + sev*3
	vic.vx = vic.vx*0.6 + ox/ol*push
	vic.vz = vic.vz*0.6 + oz/ol*push
	if hyp(vic.vx, vic.vz) > 1 {
		vic.yaw = atan2(vic.vx, vic.vz)
	}
	vic.downT = 1.6 + sev
	m, b := s.m, s.ball
	px, pz := vic.x, vic.z
	dOff := s.dir(off.team)
	ownGoalX := -dOff * HL
	inBox := math.Abs(pz) < BOX_HW && sign(px) == sign(ownGoalX) && math.Abs(px) > HL-BOX_D
	card := 0
	r := s.rand()
	if sev > 0.8 && r < 0.45 {
		card = 2
	} else if sev > 0.45 && r < 0.75 {
		card = 1
	} else if sev > 0.3 && r < 0.25 {
		card = 1
	}
	if s.mode == "1v1" && card != 0 {
		card = 1
	}
	if card == 1 {
		off.yellow++
		if off.yellow >= 2 {
			if s.mode == "1v1" {
				card = 1
			} else {
				card = 3
			}
		}
	}
	m.phase, m.phaseT, m.msg = "foul", 0, "파울!"
	m.foul = &Foul{off: off.i, vic: vic.i, x: px, z: pz, card: card, team: vic.team, pen: inBox}
	b.ctrl = -1
	b.vx *= 0.2
	b.vz *= 0.2
	s.emit(Ev{"type": "whistle", "n": 1, "strong": true})
	s.emit(Ev{"type": "foul", "off": off.i, "vic": vic.i})
}

func (s *Sim) Step(dt float64) {
	s.time += dt
	m := s.m
	m.phaseT += dt
	if s.doubleTouchT > 0 {
		s.doubleTouchT -= dt
	}
	if m.so == nil && (m.phase == "play" || m.phase == "setpiece" || m.phase == "foul") {
		m.clock += dt * (45 * 60 / s.halfSeconds)
		end := 7200.0
		if m.half >= 1 && m.half <= 4 {
			end = []float64{0, 2700, 5400, 6300, 7200}[m.half]
		}
		if m.clock >= end && m.phase != "foul" {
			m.clock = end
			tie := m.score[0] == m.score[1]
			if m.half == 1 || m.half == 3 {
				m.phase, m.phaseT, m.msg = "halftime", 0, "하프타임"
				if m.half == 3 {
					m.msg = "연장 전반 종료"
				}
				s.emit(Ev{"type": "whistle", "n": 2})
				s.emit(Ev{"type": "halftime"})
			} else if m.half == 2 && s.ko && tie {
				m.phase, m.phaseT, m.msg = "halftime", 0, "연장전"
				s.emit(Ev{"type": "whistle", "n": 2})
				s.emit(Ev{"type": "extratime"})
			} else if m.half == 4 && tie {
				s.startShootout()
			} else {
				m.phase, m.phaseT, m.msg = "fulltime", 0, "경기 종료"
				s.emit(Ev{"type": "whistle", "n": 3})
				s.emit(Ev{"type": "fulltime"})
			}
		}
	}
	if m.phase == "halftime" && m.phaseT > 6 {
		m.half++
		m.msg = ""
		if m.half >= 2 && m.half <= 4 {
			m.msg = []string{"", "", "후반전", "연장 전반", "연장 후반"}[m.half]
		}
		s.setupKickoff((m.half+1)%2, true)
		s.emit(Ev{"type": "whistle", "n": 1})
	}
	if m.so != nil {
		if m.phase == "goal" && m.phaseT > 2.2 {
			s.soNext()
		} else if m.phase == "play" {
			m.so.t += dt
			b := s.ball
			if b.held >= 0 || m.so.t > 5 || (m.so.t > 0.8 && hyp(b.vx, b.vz) < 1.2) {
				s.soResult(false)
			}
		}
	} else if m.phase == "goal" && m.phaseT > 6 {
		t := 0
		if m.lastGoal == 0 {
			t = 1
		}
		s.setupKickoff(t, false)
		m.msg = ""
	}
	if m.phase == "foul" {
		s.stepFoul()
	}
	if s.mode == "1v1" && m.phase == "kickoff" && m.phaseT > 1.4 {
		m.phase, m.phaseT, m.msg = "play", 0, ""
	}
	if (m.phase == "kickoff" || m.phase == "setpiece") && m.sp != nil && m.phaseT > orf(m.sp.timeout, 30) && m.sp.taker >= 0 {
		t := s.players[m.sp.taker]
		t.x = s.ball.x - math.Sin(t.yaw)*0.6
		t.z = s.ball.z - math.Cos(t.yaw)*0.6
		s.aiTakeSetPiece(t, true)
	}
	for _, p := range s.players {
		if p.pendKick != nil {
			k := p.pendKick
			k.t -= dt
			if k.t <= 0 {
				p.pendKick = nil
				if s.m.phase == "play" {
					s.kick(p, k.typ, k.power, k.curve, nil, true)
				}
			}
		}
		if p.runT > 0 {
			p.runT -= dt
		}
		if p.skillT > 0 {
			p.skillT -= dt
		}
		if p.fooled > 0 {
			p.fooled -= dt
		}
		if p.pressT > 0 {
			p.pressT -= dt
		}
		p.kickT += dt
		p.noCtrl -= dt
		p.callT += dt
		p.recvT += dt
		p.tackT += dt
		if p.celebrate > 0 {
			p.celebrate -= dt
		}
		if p.grabCd > 0 {
			p.grabCd -= dt
		}
		if p.downT > 0 {
			p.downT -= dt
			k := math.Exp(-dt * 3.2)
			p.vx *= k
			p.vz *= k
		}
		if p.dive > 0 {
			p.dive -= dt
		}
		if p.off && !p.gone {
			dx, dz := 0-p.x, -40-p.z
			d := hyp(dx, dz)
			if d < 1 {
				p.gone = true
			} else {
				p.vx, p.vz = dx/d*2.2, dz/d*2.2
				p.x += p.vx * dt
				p.z += p.vz * dt
				p.yaw = atan2(dx, dz)
			}
			continue
		}
		if p.gone {
			continue
		}
		if p.slideT > 0 {
			p.slideT -= dt
			p.vx *= 1 - 2.2*dt
			p.vz *= 1 - 2.2*dt
			p.x += p.vx * dt
			p.z += p.vz * dt
			s.slideContact(p)
			continue
		}
		if p.human == "" && p.downT <= 0 {
			s.ai(p, dt)
		}
		if p.human == "" {
			p.x += p.vx * dt
			p.z += p.vz * dt
		} else if p.remote && p.downT <= 0 && s.time-p.inT < 0.15 {
			p.x += p.vx * dt
			p.z += p.vz * dt
		}
		spd := hyp(p.vx, p.vz)
		if spd > 7 {
			p.stamina = clamp(p.stamina-0.05*dt, 0, 1)
		} else {
			p.stamina = clamp(p.stamina+0.04*dt, 0, 1)
		}
		if m.phase == "play" {
			p.fat = math.Min(0.22, p.fat+math.Sqrt(p.vx*p.vx+p.vz*p.vz)*dt*s.fatK)
		}
	}
	s.separate()
	s.stepBall(dt)
	s.stepRef(dt)
	s.checkPlayerAllowed()
}

func (s *Sim) slideContact(p *Player) {
	b := s.ball
	lfx, lfz := s.face(p)
	if !p.slideWon && b.held < 0 && b.y < 0.45 && hyp(b.x-(p.x+lfx*0.6), b.z-(p.z+lfz*0.6)) < 0.45 {
		fx, fz := s.face(p)
		b.vx = fx*5 + b.vx*0.2 + (s.rand()-0.5)*3
		b.vz = fz*5 + b.vz*0.2 + (s.rand()-0.5)*3
		b.vy = 0.6
		b.ctrl, b.lastTouch, b.lastTeam = -1, p.i, p.team
		p.slideWon = true
		s.emit(Ev{"type": "tackle", "p": p.i})
	}
	for _, q := range s.players {
		if q.team == p.team || !s.active(q) || q.downT > 0 || q.slideT > 0 {
			continue
		}
		dLeg := hyp(q.x-(p.x+lfx*0.35), q.z-(p.z+lfz*0.35))
		dBody := hyp(q.x-p.x, q.z-p.z)
		if dLeg < 0.75 || dBody < 0.7 {
			sp := hyp(p.vx, p.vz) * 0.6
			if !p.slideWon {
				qx, qz := s.face(q)
				fx, fz := s.face(p)
				behind := qx*fx + qz*fz
				bb := 0.0
				if behind > 0.4 {
					bb = 0.35
				}
				sev := clamp(sp/10+bb+s.rand()*0.25, 0, 1.2)
				s.foul(p, q, sev)
				if q.downT <= 0 {
					s.trip(q, p, 0.3)
				}
			} else if sp > 3 {
				s.trip(q, p, 0.1)
			}
			p.slideT = math.Min(p.slideT, 0.12)
			p.vx *= 0.25
			p.vz *= 0.25
			return
		}
	}
}

func (s *Sim) separate() {
	ps := s.players
	K := 0.3
	type obj struct {
		x, z  *float64
		isRef bool
	}
	refs := []obj{{&s.ref.x, &s.ref.z, true}}
	for _, l := range s.lines {
		refs = append(refs, obj{&l.x, &l.z, false})
	}
	for _, o := range refs {
		for _, a := range ps {
			if !s.active(a) {
				continue
			}
			dx, dz := a.x-*o.x, a.z-*o.z
			d := hyp(dx, dz)
			min := 0.9
			if d < min && d > 1e-4 {
				k := (min - d) * K / d
				if a.human == "" {
					a.x += dx * k
					a.z += dz * k
				}
				if o.isRef {
					w := 0.6
					if a.human != "" {
						w = 1.5
					}
					*o.x -= dx * k * w
					*o.z -= dz * k * w
				} else {
					*o.x -= dx * k * 0.6
				}
			}
		}
	}
	for i := 0; i < len(ps); i++ {
		a := ps[i]
		if !s.active(a) || a.slideT > 0 {
			continue
		}
		for j := i + 1; j < len(ps); j++ {
			c := ps[j]
			if !s.active(c) || c.slideT > 0 {
				continue
			}
			ad, cd := a.downT > 0, c.downT > 0
			dx, dz := c.x-a.x, c.z-a.z
			d := hyp(dx, dz)
			ra, rc := PLAYER_R, PLAYER_R
			if ad {
				ra = 0.75
			}
			if cd {
				rc = 0.75
			}
			min := ra + rc
			if d < min && d > 1e-4 {
				push, nx, nz := (min-d)*0.6, dx/d, dz/d
				wa, wc := 0.5, 0.5
				if a.human != "" {
					wa = 0
				} else if c.human != "" {
					wa = 1
				}
				if c.human != "" {
					wc = 0
				} else if a.human != "" {
					wc = 1
				}
				if ad != cd {
					wa, wc = 1, 1
					if ad {
						wa = 0
					}
					if cd {
						wc = 0
					}
				} else if wa == 0 && wc == 0 {
					wa, wc = 0.5, 0.5
				}
				a.x -= nx * push * wa
				a.z -= nz * push * wa
				c.x += nx * push * wc
				c.z += nz * push * wc
				rv := (c.vx-a.vx)*nx + (c.vz-a.vz)*nz
				if rv < 0 {
					if wa != 0 {
						a.vx += nx * rv * wa
						a.vz += nz * rv * wa
					}
					if wc != 0 {
						c.vx -= nx * rv * wc
						c.vz -= nz * rv * wc
					}
				}
			}
		}
	}
}

func (s *Sim) checkPlayerAllowed() {
	m := s.m
	if (m.phase != "setpiece" && m.phase != "kickoff") || m.sp == nil {
		return
	}
	b, sp := s.ball, m.sp
	for _, p := range s.players {
		if !s.active(p) || p.human != "" {
			continue
		}
		if p.team != sp.team {
			dx, dz := p.x-b.x, p.z-b.z
			d := hyp(dx, dz)
			min := CIRCLE
			if sp.typ == "throw" {
				min = 2
			}
			if d < min && d > 0.01 && sp.typ != "penalty" {
				step := math.Min(min-d, 4.5/60)
				p.x += dx / d * step
				p.z += dz / d * step
			}
		}
	}
}

func (s *Sim) stepBall(dt float64) {
	b, m := s.ball, s.m
	if m.phase == "foul" || m.phase == "halftime" || m.phase == "fulltime" {
		if b.held < 0 {
			s.integrateBall(dt, true)
		}
		return
	}
	if b.held >= 0 {
		h := s.players[b.held]
		if !s.active(h) {
			b.held = -1
			return
		}
		fx, fz := s.face(h)
		b.x, b.z, b.y = h.x+fx*0.35, h.z+fz*0.35, 1.05
		b.vx, b.vy, b.vz = 0, 0, 0
		return
	}
	if m.phase == "kickoff" || m.phase == "setpiece" {
		b.vx, b.vy, b.vz = 0, 0, 0
		if m.sp == nil || m.sp.typ != "throw" {
			b.y = BALL_R
		} else if m.sp.taker >= 0 && m.sp.taker < len(s.players) {
			if t := s.players[m.sp.taker]; t.human != "" && s.active(t) {
				fx, fz := s.face(t)
				b.x, b.z, b.y = t.x+fx*0.3, t.z+fz*0.3, 2.1
			}
		}
		return
	}
	s.updateControl(dt)
	for i := 0; i < 3; i++ {
		s.integrateBall(dt/3, false)
	}
	if m.phase == "play" {
		s.checkOut()
	}
}

func (s *Sim) updateControl(dt float64) {
	b := s.ball
	if s.gkCatch() {
		return
	}
	if s.m.so != nil {
		b.ctrl = -1
		return
	}
	var hum *Player
	for _, p := range s.players {
		if p.human != "" && s.active(p) && p.noCtrl <= 0 && p.downT <= 0 && p.slideT <= 0 && hyp(b.x-p.x, b.z-p.z) < 0.9 {
			hum = p
			break
		}
	}
	if b.y > 0.7 && !(hum != nil && b.y < 1.3 && b.vy < 3 && hyp(b.vx-hum.vx, b.vz-hum.vz) < 14) {
		b.ctrl = -1
		return
	}
	if b.y > 0.7 && hum != nil && b.ctrl != hum.i {
		b.y = math.Min(b.y, 0.9)
		b.vy = math.Min(b.vy, 0) * 0.2
		hum.recvT = 0
	}
	var best *Player
	bd := 1e9
	var holder *Player
	holdD := 0.0
	if b.ctrl >= 0 && s.active(s.players[b.ctrl]) {
		holder = s.players[b.ctrl]
		holdD = hyp(b.x-holder.x, b.z-holder.z)
	}
	for _, p := range s.players {
		if !s.active(p) || p.noCtrl > 0 || p.downT > 0 || p.slideT > 0 || (p.role == "GK" && p.holdT > 0) {
			continue
		}
		if s.doubleTouchT > 0 && p.i == s.lastTaker {
			continue
		}
		d := hyp(b.x-p.x, b.z-p.z)
		jr := 0.62
		if p.jk {
			jr = 0.82
		}
		if holder != nil && p != holder && p.team != holder.team && holder.downT <= 0 && (holder.skillT > 0 || d > jr || d > holdD-0.3) {
			continue
		}
		if holder != nil && p == holder && holder.skillT > 0 && d < 2.6 {
			best, bd = p, -9
			continue
		}
		rel := hyp(b.vx-p.vx, b.vz-p.vz)
		var r float64
		if p.i == b.ctrl {
			r = 1.1
			if p.remote {
				r = 1.9
			}
		} else if p.human != "" {
			r = 0.95
			if p.stats != nil {
				r += statMods(p.stats).ctrl
			}
		} else {
			r = aiBrain(p).ctrlR
		}
		relMax := 11.0
		if p.human != "" {
			relMax = 16
		}
		if d < r && rel < relMax {
			score := d
			if p.i == b.ctrl {
				score -= 0.25
				if p.human != "" {
					score -= 0.2
				}
			}
			if score < bd {
				bd, best = score, p
			}
		}
	}
	if best == nil {
		b.ctrl = -1
		return
	}
	if b.ctrl != best.i {
		if s.offTouch(best) {
			return
		}
		b.lastTouch, b.lastTeam = best.i, best.team
		s.emit(Ev{"type": "touch", "p": best.i})
		if hyp(b.vx, b.vz) > 3.5 && best.recvT > 1 {
			best.recvT = 0
		}
		var keep float64
		if best.human != "" {
			keep = 0.2
			if best.stats != nil {
				keep = statMods(best.stats).touch
			}
		} else {
			keep = aiBrain(best).keep
		}
		b.vx = best.vx + (b.vx-best.vx)*keep
		b.vz = best.vz + (b.vz-best.vz)*keep
		b.vy *= 0.3
		b.wx *= 0.3
		b.wy *= 0.3
		b.wz *= 0.3
	}
	b.ctrl = best.i
	if best.skillT > 0 {
		return
	}
	sp := hyp(best.vx, best.vz)
	var fx, fz float64
	if sp > 0.6 {
		fx, fz = best.vx/sp, best.vz/sp
	} else {
		fx, fz = s.face(best)
	}
	rx, rz := b.x-best.x, b.z-best.z
	ahead, lat := rx*fx+rz*fz, rx*-fz+rz*fx
	bAlong := b.vx*fx + b.vz*fz
	if best.remote {
		lead := 0.55 + math.Min(sp, 9)*0.07
		tx, tz := best.x+fx*lead, best.z+fz*lead
		k := math.Min(1, dt*14)
		b.vx += ((tx-b.x)*9 + best.vx - b.vx) * k
		b.vz += ((tz-b.z)*9 + best.vz - b.vz) * k
		if sp > 1.8 && s.time-best.lastTouchT > 0.35 {
			best.lastTouchT = s.time
			s.emit(Ev{"type": "dribble", "p": best.i})
		}
	} else if sp > 1.8 {
		if ahead < 0.5 && bAlong < sp*1.15 && s.time-best.lastTouchT > 0.18 {
			var push float64
			if best.human != "" {
				push = sp*1.1 + 0.5
				if best.sprint {
					push += 0.9
				}
			} else {
				push = sp*1.18 + 0.7
				if best.sprint {
					push += 1.0
				}
			}
			b.vx = fx*push - (-fz)*lat*2.5
			b.vz = fz*push - fx*lat*2.5
			best.lastTouchT = s.time
			s.emit(Ev{"type": "dribble", "p": best.i})
		} else {
			b.vx -= (-fz) * lat * 2.0 * dt * 10
			b.vz -= fx * lat * 2.0 * dt * 10
		}
	} else {
		tx, tz := best.x+fx*0.5, best.z+fz*0.5
		k := math.Min(1, dt*8)
		b.vx += ((tx-b.x)*4 + best.vx - b.vx) * k
		b.vz += ((tz-b.z)*4 + best.vz - b.vz) * k
	}
}

func (s *Sim) gkCatch() bool {
	b := s.ball
	for _, p := range s.players {
		if p.role != "GK" || !s.active(p) || p.downT > 0 || p.noCtrl > 0 {
			continue
		}
		own := -s.dir(p.team) * HL
		inBox := sign(b.x) == sign(own) && math.Abs(b.x) > HL-BOX_D && math.Abs(b.z) < BOX_HW
		if !inBox {
			continue
		}
		if p.trk && p.beaten {
			continue
		}
		if b.ctrl >= 0 && s.players[b.ctrl].team != p.team && p.dive <= 0 {
			if p.grabCd > 0 || hyp(b.x-p.x, b.z-p.z) > 0.95 {
				continue
			}
			p.grabCd = 1
			if s.rand() > 0.45 {
				continue
			}
		}
		reach := 0.95
		if b.y < 0.45 {
			reach = 0.85
		}
		if p.dive > 0 {
			extra := 0.1
			if s.mode == "11" {
				extra = 0.3
			} else if _, ok := small[s.mode]; ok {
				extra = 0.2
			}
			reach = 1.6 + extra
		}
		d := hyp(b.x-p.x, b.z-p.z)
		ylim := 2.5
		if p.dive > 0 {
			ylim = 2.3
		}
		if d < reach && b.y < ylim {
			if b.lastTouch >= 0 {
				lt := s.players[b.lastTouch]
				if lt.team == p.team && b.lastTouch != p.i && b.y < 0.5 {
					continue
				}
			}
			sp := hyp3(b.vx, b.vy, b.vz)
			cp := 0.5
			if sp < 14 {
				cp = 0.97
			} else if sp < 24 {
				cp = 0.78
			}
			if p.stats != nil {
				cp *= math.Max(0.75, math.Min(1.2, 1+(p.stats.Def+p.stats.Phy-140)*0.006))
			}
			dk := 1.0
			if p.dive > 0 {
				dk = 0.85
			}
			if s.rand() < cp*dk {
				b.held, b.ctrl, b.lastTouch, b.lastTeam = p.i, -1, p.i, p.team
				p.holdT = 0.01
				if sp > 12 {
					s.emit(Ev{"type": "save", "p": p.i})
				}
			} else {
				away := -sign(own)
				b.vx = away * (4 + sp*0.3) * (0.6 + s.rand()*0.6)
				b.vz = (s.rand() - 0.5) * sp * 0.8
				b.vy = 2 + s.rand()*4
				b.lastTouch, b.lastTeam = p.i, p.team
				p.noCtrl = 0.6
				s.emit(Ev{"type": "save", "p": p.i, "parry": true})
			}
			return true
		}
	}
	return false
}

func (s *Sim) integrateBall(dt float64, simple bool) {
	b := s.ball
	v := hyp3(b.vx, b.vy, b.vz)
	onGround := b.y <= BALL_R+0.005 && math.Abs(b.vy) < 0.6
	if !onGround {
		b.vy -= GRAV * dt
		b.vx -= DRAG * v * b.vx * dt
		b.vy -= DRAG * v * b.vy * dt
		b.vz -= DRAG * v * b.vz * dt
		b.vx += MAGNUS * (b.wy*b.vz - b.wz*b.vy) * dt
		b.vy += MAGNUS * (b.wz*b.vx - b.wx*b.vz) * dt
		b.vz += MAGNUS * (b.wx*b.vy - b.wy*b.vx) * dt
		b.wx *= 1 - 0.3*dt
		b.wy *= 1 - 0.3*dt
		b.wz *= 1 - 0.3*dt
	} else {
		b.vy = 0
		b.y = BALL_R
		h := hyp(b.vx, b.vz)
		if h > 0 {
			dec := math.Min(h, (0.9+h*0.18)*dt)
			b.vx -= b.vx / h * dec
			b.vz -= b.vz / h * dec
		}
		b.wy *= 1 - 3*dt
		if b.ctrl < 0 {
			b.wx = b.vz / BALL_R
			b.wz = -b.vx / BALL_R
		}
	}
	nSub := 1
	if !simple {
		nSub = int(math.Max(1, math.Min(8, math.Ceil(hyp3(b.vx, b.vy, b.vz)*dt/0.1))))
	}
	sdt := dt / float64(nSub)
	for k := 0; k < nSub; k++ {
		x0, y0, z0 := b.x, b.y, b.z
		b.x += b.vx * sdt
		b.y += b.vy * sdt
		b.z += b.vz * sdt
		if b.y < BALL_R {
			b.y = BALL_R
			if b.vy < -1.2 {
				s.emit(Ev{"type": "bounce", "v": -b.vy})
				b.vy = -b.vy * 0.58
				sx, sz := b.vx+b.wz*BALL_R, b.vz-b.wx*BALL_R
				b.vx = (b.vx - sx*0.2) * 0.95
				b.vz = (b.vz - sz*0.2) * 0.95
				b.wx = b.wx*0.45 + b.vz/BALL_R*0.25
				b.wz = b.wz*0.45 - b.vx/BALL_R*0.25
			} else {
				b.vy = 0
			}
		}
		if simple {
			continue
		}
		for _, sx := range []float64{-1, 1} {
			px := sx * (HL + 0.06)
			for _, sz := range []float64{-1, 1} {
				pz := sz * (GOAL_HW + 0.06)
				dx, dz := b.x-px, b.z-pz
				d := hyp(dx, dz)
				r := BALL_R + 0.06
				if d < r && b.y < GOAL_H+0.06 && d > 0 {
					nx, nz := dx/d, dz/d
					vn := b.vx*nx + b.vz*nz
					if vn < 0 {
						b.vx -= 1.75 * vn * nx
						b.vz -= 1.75 * vn * nz
						b.x, b.z = px+nx*r, pz+nz*r
						s.emit(Ev{"type": "post", "v": -vn})
					}
				}
			}
			if math.Abs(b.z) < GOAL_HW+0.06 {
				dx, dy := b.x-px, b.y-(GOAL_H+0.06)
				d := hyp(dx, dy)
				r := BALL_R + 0.06
				if d < r && d > 0 {
					nx, ny := dx/d, dy/d
					vn := b.vx*nx + b.vy*ny
					if vn < 0 {
						b.vx -= 1.7 * vn * nx
						b.vy -= 1.7 * vn * ny
						b.x = px + nx*r
						b.y = GOAL_H + 0.06 + ny*r
						s.emit(Ev{"type": "post", "v": -vn, "bar": true})
					}
				}
			}
		}
		if b.held < 0 && b.y < 2.1 {
		outer:
			for _, p := range s.players {
				if !s.active(p) || p.i == b.ctrl || (p.noCtrl > 0 && p.i == b.lastTouch) {
					continue
				}
				if math.Abs(b.x-p.x) > 1.2 || math.Abs(b.z-p.z) > 1.2 {
					continue
				}
				for _, c := range bodyParts(p) {
					cx, cy, cz := capClosest(c, b.x, b.y, b.z)
					dx, dy, dz := b.x-cx, b.y-cy, b.z-cz
					d := hyp3(dx, dy, dz)
					r := c.r + BALL_R
					if d >= r {
						continue
					}
					if d < 1e-5 {
						dx, dy, dz = b.x-p.x, 0, b.z-p.z
					}
					dl := orf(hyp3(dx, dy, dz), 1)
					nx, ny, nz := dx/dl, dy/dl, dz/dl
					rvx, rvy, rvz := b.vx-p.vx, b.vy, b.vz-p.vz
					vn := rvx*nx + rvy*ny + rvz*nz
					b.x = cx + nx*r
					b.y = math.Max(BALL_R, cy+ny*r)
					b.z = cz + nz*r
					if vn < 0 {
						j := -(1 + c.e) * vn
						tvx, tvy, tvz := rvx-vn*nx, rvy-vn*ny, rvz-vn*nz
						fr := 0.75
						if c.k == "chest" {
							fr = 0.45
						}
						b.vx = p.vx + tvx*fr + (vn+j)*nx
						b.vy = tvy*fr + (vn+j)*ny
						b.vz = p.vz + tvz*fr + (vn+j)*nz
						b.wx *= 0.4
						b.wy *= 0.4
						b.wz *= 0.4
						b.lastTouch, b.lastTeam = p.i, p.team
						if -vn > 6 {
							s.emit(Ev{"type": "block", "v": -vn, "p": p.i, "part": c.k})
						} else if -vn > 1.5 {
							s.emit(Ev{"type": "touch", "p": p.i, "part": c.k})
						}
					}
					continue outer
				}
			}
		}
		for _, sx := range []float64{-1, 1} {
			s.netPhys(sx, sdt)
			s.netGuard(sx, x0, y0, z0)
		}
		s.boards(x0, z0)
	}
	if simple {
		return
	}
	if math.Abs(b.z) > HW+5 {
		b.z = sign(b.z) * (HW + 5)
		b.vz *= -0.4
	}
	if math.Abs(b.x) > HL+5.5 {
		b.x = sign(b.x) * (HL + 5.5)
		b.vx *= -0.4
	}
}

func (s *Sim) netGuard(sx, x0, y0, z0 float64) {
	b := s.ball
	inG := func(x, y, z float64) bool {
		return sign(x) == sx && math.Abs(x) > HL && math.Abs(x) < HL+GOAL_D && math.Abs(z) < GOAL_HW && y < GOAL_H
	}
	was, now := inG(x0, y0, z0), inG(b.x, b.y, b.z)
	if was == now {
		return
	}
	hit := 0.0
	if !was {
		if math.Abs(x0) <= HL {
			return
		}
		if math.Abs(z0) >= GOAL_HW {
			hit = math.Abs(b.vz)
			b.z = sign(z0) * (GOAL_HW + 0.02)
			b.vz *= -0.15
			b.vx *= 0.55
			b.vy *= 0.7
		} else if y0 >= GOAL_H {
			hit = math.Abs(b.vy)
			b.y = GOAL_H + 0.02
			b.vy *= -0.15
			b.vx *= 0.55
			b.vz *= 0.55
		} else {
			hit = math.Abs(b.vx)
			b.x = sx * (HL + GOAL_D + 0.02)
			b.vx *= -0.15
			b.vz *= 0.55
		}
	} else {
		if math.Abs(b.x) <= HL {
			return
		}
		if math.Abs(b.z) >= GOAL_HW {
			hit = math.Abs(b.vz)
			b.z = sign(b.z) * (GOAL_HW - 0.02)
			b.vz *= -0.15
			b.vx *= 0.6
		} else if b.y >= GOAL_H {
			hit = math.Abs(b.vy)
			b.y = GOAL_H - 0.02
			b.vy *= -0.15
			b.vx *= 0.6
		} else {
			hit = math.Abs(b.vx)
			b.x = sx * (HL + GOAL_D - 0.02)
			b.vx *= -0.15
			b.vz *= 0.6
			b.vy *= 0.8
		}
	}
	b.wx *= 0.3
	b.wy *= 0.3
	b.wz *= 0.3
	if hit > 2.5 && !(b.netCool > 0) {
		b.netCool = 0.5
		s.emit(Ev{"type": "net", "v": hit, "nx": 0, "ny": 0, "nz": 0, "x": b.x, "y": b.y, "z": b.z})
	}
}

func (s *Sim) boards(x0, z0 float64) {
	b := s.ball
	BX, BZ, IN := HL+3.0, HW+3.0, 0.08+BALL_R
	if b.y > 0.96+BALL_R {
		return
	}
	if math.Abs(z0) < BZ-IN+0.001 && math.Abs(b.z) > BZ-IN && math.Abs(b.x) < BX+0.1 {
		sz := sign(b.z)
		b.z = sz * (BZ - IN)
		if b.vz*sz > 0 {
			if math.Abs(b.vz) > 3 {
				s.emit(Ev{"type": "board", "v": math.Abs(b.vz), "x": b.x, "z": b.z})
			}
			b.vz = -b.vz * 0.45
			b.vx *= 0.8
			b.wx *= 0.5
			b.wz *= 0.5
		}
	}
	if math.Abs(x0) < BX-IN+0.001 && math.Abs(b.x) > BX-IN && math.Abs(b.z) > 5.5 && math.Abs(b.z) < BZ+0.1 {
		sx := sign(b.x)
		b.x = sx * (BX - IN)
		if b.vx*sx > 0 {
			if math.Abs(b.vx) > 3 {
				s.emit(Ev{"type": "board", "v": math.Abs(b.vx), "x": b.x, "z": b.z})
			}
			b.vx = -b.vx * 0.45
			b.vz *= 0.8
			b.wx *= 0.5
			b.wz *= 0.5
		}
	}
}

func (s *Sim) netPhys(sx, dt float64) {
	b := s.ball
	ax := math.Abs(b.x)
	if sign(b.x) != sx || ax < HL {
		return
	}
	if b.netCool > 0 {
		b.netCool -= dt
	}
	back := HL + GOAL_D - 0.04
	K, C, MAXP := 700.0, 18.0, 0.6
	insideBox := math.Abs(b.z) < GOAL_HW && b.y < GOAL_H
	type face struct{ nx, ny, nz, pen float64 }
	var faces []face
	sz := sign(b.z)
	if sz == 0 {
		sz = 1
	}
	if b.inGoal || (insideBox && ax > HL+BALL_R) {
		faces = append(faces, face{sx, 0, 0, ax + BALL_R - back})
		faces = append(faces, face{0, 0, sz, math.Abs(b.z) + BALL_R - GOAL_HW})
		faces = append(faces, face{0, 1, 0, b.y + BALL_R - GOAL_H})
	} else if ax < back+0.3 {
		if b.y < GOAL_H && math.Abs(b.z) > GOAL_HW && math.Abs(b.z)-BALL_R < GOAL_HW && ax > HL+0.1 && ax < back {
			faces = append(faces, face{0, 0, -sign(b.z), GOAL_HW - (math.Abs(b.z) - BALL_R)})
		}
		if b.y > GOAL_H && b.y-BALL_R < GOAL_H && math.Abs(b.z) < GOAL_HW && ax > HL+0.1 && ax < back {
			faces = append(faces, face{0, -1, 0, GOAL_H - (b.y - BALL_R)})
		}
		if ax > back && ax-BALL_R < back && math.Abs(b.z) < GOAL_HW && b.y < GOAL_H {
			faces = append(faces, face{-sx, 0, 0, back - (ax - BALL_R)})
		}
	}
	for _, f := range faces {
		nx, ny, nz, pen := f.nx, f.ny, f.nz, f.pen
		if pen <= 0 {
			continue
		}
		vn := b.vx*nx + b.vy*ny + b.vz*nz
		if vn > 2.5 && !(b.netCool > 0) {
			b.netCool = 0.5
			s.emit(Ev{"type": "net", "v": vn, "nx": nx, "ny": ny, "nz": nz, "x": b.x, "y": b.y, "z": b.z})
		}
		acc := -K*pen - C*math.Max(0, vn) - 3*math.Min(0, vn)
		b.vx += nx * acc * dt
		b.vy += ny * acc * dt
		b.vz += nz * acc * dt
		if vr := b.vx*nx + b.vy*ny + b.vz*nz; vr < -1.2 {
			d := -1.2 - vr
			b.vx += nx * d
			b.vy += ny * d
			b.vz += nz * d
		}
		vn2 := b.vx*nx + b.vy*ny + b.vz*nz
		fr := math.Max(0, 1-7*dt)
		b.vx = (b.vx-vn2*nx)*fr + vn2*nx
		b.vy = (b.vy-vn2*ny)*fr + vn2*ny
		b.vz = (b.vz-vn2*nz)*fr + vn2*nz
		b.wx *= fr
		b.wy *= fr
		b.wz *= fr
		if pen > MAXP {
			b.x -= nx * (pen - MAXP)
			b.y -= ny * (pen - MAXP)
			b.z -= nz * (pen - MAXP)
			if v3 := b.vx*nx + b.vy*ny + b.vz*nz; v3 > 0 {
				b.vx -= nx * v3 * 1.1
				b.vy -= ny * v3 * 1.1
				b.vz -= nz * v3 * 1.1
			}
		}
	}
}

func (s *Sim) checkOut() {
	b, m := s.ball, s.m
	if math.Abs(b.x) > HL+BALL_R {
		side := sign(b.x)
		if math.Abs(b.z) < GOAL_HW && b.y < GOAL_H {
			if m.so != nil {
				if !b.inGoal && m.phase == "play" {
					b.inGoal = true
					s.soResult(true)
				}
				return
			}
			if !b.inGoal {
				b.inGoal = true
				scorer := 1
				if s.dir(0) == side {
					scorer = 0
				}
				m.score[scorer]++
				m.lastGoal, m.phase, m.phaseT = scorer, "goal", 0
				var lt *Player
				if b.lastTouch >= 0 {
					lt = s.players[b.lastTouch]
				}
				own := lt != nil && lt.team != scorer
				m.msg = "GOAL!"
				gi := &GoalInfo{Team: scorer, Own: own, Minute: int(math.Floor(m.clock/60)) + 1}
				if lt != nil {
					gi.Name, gi.Num = lt.name, lt.num
				}
				m.goalInfo = gi
				for _, p := range s.players {
					if p.team == scorer {
						p.celebrate = 5.5
					}
				}
				b.ctrl = -1
				s.emit(Ev{"type": "goal", "team": scorer, "p": b.lastTouch, "own": own})
			}
			return
		}
		if m.so != nil {
			if m.phase == "play" {
				s.soResult(false)
			}
			return
		}
		s.emit(Ev{"type": "out"})
		attacking := s.dir(b.lastTeam) == side
		zs := -1.0
		if b.z > 0 {
			zs = 1
		}
		if attacking {
			s.setPiece("goalkick", 1-b.lastTeam, side*(HL-SIX_D), zs*4.5)
		} else {
			sz := sign(b.z)
			if sz == 0 {
				sz = 1
			}
			s.setPiece("corner", 1-b.lastTeam, side*(HL-0.3), sz*(HW-0.3))
		}
		return
	}
	if math.Abs(b.z) > HW+BALL_R {
		if m.so != nil {
			if m.phase == "play" {
				s.soResult(false)
			}
			return
		}
		s.emit(Ev{"type": "out"})
		s.setPiece("throw", 1-b.lastTeam, clamp(b.x, -HL+1, HL-1), sign(b.z)*(HW+0.25))
	}
}

func (s *Sim) stepFoul() {
	m, r := s.m, s.ref
	f := m.foul
	if f == nil {
		return
	}
	if m.phaseT > 0.9 && f.card != 0 && r.cardT == 0 {
		if f.card == 3 {
			r.card = 2
		} else {
			r.card = f.card
		}
		r.cardT = 0.001
		r.cardTarget = f.off
		o := s.players[f.off]
		col := "yellow"
		if r.card == 2 {
			col = "red"
		}
		s.emit(Ev{"type": "card", "color": col, "p": f.off, "second": f.card == 3})
		if r.card == 2 {
			if f.card == 3 {
				m.msg = "경고 누적 퇴장!"
			} else {
				m.msg = "레드카드!"
			}
			o.pendingOff = true
		} else {
			m.msg = "옐로카드"
		}
	}
	done := m.phaseT > 1.8
	if f.card != 0 {
		done = m.phaseT > 4.2
	}
	if done {
		r.card, r.cardT, r.cardTarget = 0, 0, -1
		o := s.players[f.off]
		if o.pendingOff {
			o.off, o.pendingOff = true, false
			if o.human != "" {
				id := o.human
				o.human = ""
				s.AddHuman(id, o.team, "", nil, "")
			}
			if s.ball.held == o.i {
				s.ball.held = -1
			}
		}
		d := s.dir(f.team)
		if f.pen {
			s.setPiece("penalty", f.team, d*(HL-PEN), 0)
		} else {
			s.setPiece("freekick", f.team, clamp(f.x, -HL+1, HL-1), clamp(f.z, -HW+1, HW-1))
		}
	}
}

func (s *Sim) stepRef(dt float64) {
	r, b, m := s.ref, s.ball, s.m
	var tx, tz float64
	if m.phase == "foul" && m.foul != nil {
		tx, tz = m.foul.x-3, m.foul.z-2.5
		if r.cardTarget >= 0 {
			o := s.players[r.cardTarget]
			tx, tz = o.x-2.2, o.z-1.2
		}
	} else if m.phase == "kickoff" {
		tx, tz = -4, -9
	} else {
		sb := sign(b.x)
		if sb == 0 {
			sb = 1
		}
		tx = b.x*0.82 - sb*3
		zz := 10.0
		if b.z > 0 {
			zz = -10
		}
		tz = clamp(b.z*0.4+zz*0.6, -26, 26)
	}
	{
		bx, bz := tx-b.x, tz-b.z
		bd := hyp(bx, bz)
		if bd < 4 && m.phase == "play" {
			if bd > 0.1 {
				tx, tz = b.x+bx/bd*4, b.z+bz/bd*4
			} else {
				tx, tz = b.x-4, b.z
			}
		}
	}
	tx = clamp(tx, -HL+2, HL-2)
	tz = clamp(tz, -HW+2, HW-2)
	if !r.hasST {
		r.stx, r.stz, r.hasST = tx, tz, true
	}
	kr := 1 - math.Exp(-dt*1.6)
	r.stx += (tx - r.stx) * kr
	r.stz += (tz - r.stz) * kr
	{
		dx, dz := r.stx-r.x, r.stz-r.z
		d := hyp(dx, dz)
		spd := 0.0
		if d > 0.4 {
			mx := 3.4
			if d > 10 {
				mx = 6.5
			}
			spd = arriveSpeed(d, mx, moveRef.brake)
		}
		var vx, vz float64
		if d > 0.01 {
			vx, vz = dx/d*spd, dz/d*spd
		}
		locomote(&r.vx, &r.vz, vx, vz, dt, moveRef)
	}
	r.x += r.vx * dt
	r.z += r.vz * dt
	lx, lz := b.x, b.z
	if r.cardTarget >= 0 {
		lx, lz = s.players[r.cardTarget].x, s.players[r.cardTarget].z
	}
	rs := hyp(r.vx, r.vz)
	tyL, tyV := atan2(lx-r.x, lz-r.z), atan2(r.vx, r.vz)
	wv := 0.0
	if r.cardTarget < 0 {
		wv = math.Min(1, math.Max(0, (rs-2.2)/1.5))
	}
	turnTo(&r.yaw, tyL+angDiff(tyV, tyL)*wv, dt, 5)
	if r.cardT > 0 {
		r.cardT += dt
	}
	r.point = 0
	if m.phase == "setpiece" && m.phaseT < 2.5 {
		r.point = 1
	}
	defLine := func(side float64) float64 {
		var xs []float64
		for _, p := range s.players {
			if s.active(p) && sign(p.x) == side {
				xs = append(xs, math.Abs(p.x))
			}
		}
		sort.Sort(sort.Reverse(sort.Float64Slice(xs)))
		second := 0.0
		if len(xs) > 1 {
			second = xs[1]
		}
		bb := 0.0
		if sign(b.x) == side {
			bb = math.Abs(b.x)
		}
		return math.Max(second, bb) * side
	}
	lt := []float64{clamp(defLine(1), 0, HL), clamp(defLine(-1), -HL, 0)}
	for i, l := range s.lines {
		if math.IsNaN(l.vx) || math.IsInf(l.vx, 0) {
			l.vx = 0
		}
		dx := lt[i] - l.x
		want := 0.0
		if math.Abs(dx) >= 0.3 {
			want = sign(dx) * math.Min(7, math.Sqrt(2*9*0.55*math.Abs(dx)))
		}
		dv := want - l.vx
		lim := 14 * dt
		if math.Abs(want) > math.Abs(l.vx) {
			lim = 10 * dt
		}
		if math.Abs(dv) < lim {
			l.vx += dv
		} else {
			l.vx += sign(dv) * lim
		}
		l.x += l.vx * dt
		if l.flag > 0 {
			l.flag -= dt
		}
	}
}

func (s *Sim) ai(p *Player, dt float64) {
	m, b := s.m, s.ball
	d := s.dir(p.team)
	tx, tz, speed, faceBall := p.x, p.z, 0.0, true
	p.think -= dt
	if m.so != nil && m.phase == "play" {
		if p.role == "GK" && p.team != m.so.turn {
			s.aiGK(p, dt)
			return
		}
		s.moveTo(p, p.x, p.z, 0, dt, true)
		return
	}
	if p.fooled > 0 && m.phase == "play" && b.ctrl != p.i {
		s.moveTo(p, p.x, p.z, 0, dt, true)
		return
	}
	switch {
	case m.phase == "goal":
		if p.celebrate > 0 {
			i := float64(p.i % 5)
			sfz := sign(p.fz)
			if sfz == 0 {
				sfz = 1
			}
			tx, tz, speed = d*30+math.Cos(i)*8, sfz*28, 6
		} else {
			tx, tz, speed = p.x*0.98, p.z, 1.2
		}
	case m.phase == "halftime" || m.phase == "fulltime":
		tx, tz, speed = 0, -39, 1.6
	case m.phase == "kickoff" || m.phase == "setpiece":
		if m.sp != nil && m.sp.taker == p.i {
			s.aiSetPieceTaker(p, dt)
			return
		}
		tx, tz = s.setPieceSpot(p)
		dd := hyp(tx-p.x, tz-p.z)
		if dd < 0.6 {
			speed = 0
		} else {
			speed = math.Min(6, 1.2+dd*0.5)
		}
	case m.phase == "foul":
		tx, tz = s.formationSpot(p)
		speed = 2.2
	case p.role == "GK":
		s.aiGK(p, dt)
		return
	case b.ctrl == p.i:
		s.aiCarrier(p, dt)
		return
	default:
		var ctrlP *Player
		if b.ctrl >= 0 {
			ctrlP = s.players[b.ctrl]
		}
		chaser := s.chaserOf(p.team)
		tk := s.tac[p.team]
		if p.runT > 0 && chaser != p {
			tx, tz, speed = p.runX, p.runZ, 8.2
		} else if ctrlP != nil && ctrlP.team != p.team && chaser != p && s.helper(p.team) == p {
			tx, tz, speed = ctrlP.x, ctrlP.z, 7.6
			if hyp(ctrlP.x-p.x, ctrlP.z-p.z) < 1.6 && p.think <= 0 {
				p.think = aiBrain(p).tackleCd + s.rand()*0.5
				s.standTackle(p)
			}
		} else if chaser == p {
			br := aiBrain(p)
			p.seeT -= dt
			if p.see == nil || p.seeT <= 0 {
				p.see = &See{b.x, b.z, b.vx, b.vz, s.time}
				p.seeT = br.react * (0.7 + s.rand()*0.6)
			}
			age := s.time - p.see.t
			sx, sz := p.see.x+p.see.vx*age, p.see.z+p.see.vz*age
			t := 0.25 + hyp(sx-p.x, sz-p.z)/14
			tx, tz = sx+p.see.vx*t, sz+p.see.vz*t
			speed = br.chase
			if hyp(b.x-p.x, b.z-p.z) > 22 {
				speed *= 0.85
			}
			speed *= 1 + float64(tk.Press)*0.1
			if ctrlP != nil && ctrlP.team != p.team {
				dd := hyp(ctrlP.x-p.x, ctrlP.z-p.z)
				if dd < 1.6 && p.think <= 0 {
					p.think = br.tackleCd + s.rand()*0.5
					if s.rand() < 0.07 && p.stamina > 0.3 {
						s.startSlide(p)
					} else {
						s.standTackle(p)
					}
				}
			}
			if b.y > 1.2 && hyp(b.x-p.x, b.z-p.z) < 1.0 && b.vy < 0 {
				s.kick(p, "header", 0.6, 0, &pt{d * HL, 0}, false)
			}
		} else {
			tx, tz = s.formationSpot(p)
			if ctrlP != nil && ctrlP.team == p.team && (p.role == "FW" || p.role == "MF") {
				if p.role == "FW" {
					tx += d * 5
				} else {
					tx += d * 2
				}
			}
			if s.offsOn && m.phase == "play" {
				ol, bx := s.offLine(p.team), b.x*d
				if tx*d > ol-0.8 && tx*d > bx {
					tx = math.Max(ol-0.8, bx) * d
				}
			}
			dd := hyp(tx-p.x, tz-p.z)
			if dd < 0.8 {
				speed = 0
			} else {
				speed = math.Min(7.0, 1.4+dd*0.55)
			}
		}
	}
	s.moveTo(p, tx, tz, speed, dt, faceBall)
}

func (s *Sim) moveTo(p *Player, tx, tz, speed, dt float64, faceBall bool) {
	if !p.hasST || hyp(tx-p.stx, tz-p.stz) > 12 {
		p.stx, p.stz, p.hasST = tx, tz, true
	}
	kr := 4.0
	if speed > 7.5 {
		kr = 16
	}
	kk := 1 - math.Exp(-dt*kr)
	p.stx += (tx - p.stx) * kk
	p.stz += (tz - p.stz) * kk
	dx, dz := p.stx-p.x, p.stz-p.z
	dd := hyp(dx, dz)
	var tvx, tvz float64
	if dd > 0.2 && speed > 0 {
		st := 1.0
		if p.stamina < 0.2 {
			st = 0.75
		}
		sp := arriveSpeed(dd, speed*st*orf(p.spdK, 1)*(1-p.fat), moveAI.brake)
		tvx, tvz = dx/dd*sp, dz/dd*sp
	}
	mp := moveAI
	if p.mvAI != nil {
		mp = *p.mvAI
	}
	locomote(&p.vx, &p.vz, tvx, tvz, dt, mp)
	sp := hyp(p.vx, p.vz)
	tyV, tyB := atan2(p.vx, p.vz), atan2(s.ball.x-p.x, s.ball.z-p.z)
	var wv float64
	if faceBall {
		wv = math.Min(1, math.Max(0, (sp-1.5)/2.5))
	} else {
		wv = math.Min(1, math.Max(0, (sp-0.4)/0.8))
	}
	ty := tyB + angDiff(tyV, tyB)*wv
	if sp < 0.05 && !faceBall {
		ty = p.yaw
	}
	turnTo(&p.yaw, ty, dt, 6+sp*0.3)
}

func (s *Sim) chaserOf(team int) *Player {
	b := s.ball
	if b.held >= 0 {
		return nil
	}
	if b.ctrl >= 0 && s.players[b.ctrl].team == team {
		return nil
	}
	key := int(math.Floor(s.time * 4))
	if s.chaseSet[team] && s.chaseKey[team] == key {
		return s.chase[team]
	}
	var best *Player
	bd := 1e9
	for _, p := range s.players {
		if p.team != team || !s.active(p) || p.role == "GK" || p.downT > 0 {
			continue
		}
		t := 0.3
		d := hyp(b.x+b.vx*t-p.x, b.z+b.vz*t-p.z)
		if p.human != "" {
			d += 3
		}
		if s.chaseSet[team] && s.chase[team] == p {
			d -= 2.5
		}
		if d < bd {
			bd, best = d, p
		}
	}
	if best != nil && best.human != "" {
		var b2 *Player
		bd2 := 1e9
		for _, p := range s.players {
			if p.team != team || !s.active(p) || p.role == "GK" || p.human != "" || p.downT > 0 {
				continue
			}
			d := hyp(b.x-p.x, b.z-p.z)
			if d < bd2 {
				bd2, b2 = d, p
			}
		}
		if bd2 < 14 {
			best = b2
		} else {
			best = nil
		}
	}
	s.chaseKey[team], s.chaseSet[team], s.chase[team] = key, true, best
	return best
}

func (s *Sim) formationSpot(p *Player) (float64, float64) {
	b := s.ball
	d := s.dir(p.team)
	bfx := b.x * d
	poss := b.lastTeam == p.team
	fx := p.fx + 26 + bfx*0.62
	if poss {
		fx += 8
	} else {
		fx -= 4
	}
	fx += float64(s.tac[p.team].Att) * 5
	fzk := 0.8
	if poss {
		fzk = 1.05
	}
	fz := p.fz*fzk + b.z*0.28
	switch p.role {
	case "DF":
		fx = math.Min(fx, math.Min(bfx+4, 18))
	case "MF":
		fx = math.Min(fx, 34)
	default:
		fx = math.Min(fx, 42)
	}
	fx = clamp(fx, -HL+6, HL-4)
	fz = clamp(fz, -HW+2, HW-2)
	return fx * d, fz
}

func (s *Sim) setPieceSpot(p *Player) (float64, float64) {
	m := s.m
	sp := m.sp
	if m.phase == "kickoff" || sp == nil || sp.typ == "penalty" || m.so != nil {
		return p.tx, p.tz
	}
	if sp.typ == "corner" {
		att := sp.team == p.team
		gx := sign(sp.x) * HL
		if p.role == "GK" {
			if att {
				return -gx * 0.75, 0
			}
			return gx - sign(gx)*0.6, 0
		}
		if att {
			if p.role == "DF" && (p.num == 2 || p.num == 3) {
				return sign(gx) * 15, p.fz * 0.6
			}
			return gx - sign(gx)*(6+float64(p.i%6)*1.8), float64((p.i*7)%13-6) * 1.4
		}
		return gx - sign(gx)*(4+float64(p.i%5)*2), float64((p.i*5)%11-5) * 1.6
	}
	if sp.typ == "goalkick" {
		fx, fz := s.formationSpot(p)
		return fx * 0.75, fz
	}
	if sp.typ == "freekick" && sp.team != p.team {
		gx := -s.dir(sp.team) * -HL
		toGoal := hyp(gx-sp.x, -sp.z)
		if toGoal < 32 && (p.role == "FW" || p.role == "MF") && p.i%3 != 0 {
			dx, dz := gx-sp.x, 0-sp.z
			dl := hyp(dx, dz)
			k := float64(p.i%4) - 1.5
			return sp.x + dx/dl*9.4 - dz/dl*k*0.65, sp.z + dz/dl*9.4 + dx/dl*k*0.65
		}
	}
	return s.formationSpot(p)
}

func (s *Sim) aiSetPieceTaker(p *Player, dt float64) {
	m, b := s.m, s.ball
	sp := m.sp
	d := s.dir(p.team)
	ay := atan2(d*HL-b.x, 0-b.z)
	if sp.typ == "throw" {
		ay = atan2(d*6, -sign(b.z)*8)
	}
	if sp.typ == "kickoff" {
		ay = atan2(-d, 0.1)
	}
	back := 0.75
	if sp.typ == "throw" {
		back = 0.3
	}
	tx, tz := b.x-math.Sin(ay)*back, b.z-math.Cos(ay)*back
	s.moveTo(p, tx, tz, 6, dt, false)
	turnTo(&p.yaw, ay, dt, 8)
	if hyp(tx-p.x, tz-p.z) < 0.45 && m.phaseT > sp.wait {
		s.aiTakeSetPiece(p, false)
	}
}

func (s *Sim) aiTakeSetPiece(p *Player, forced bool) {
	m, b := s.m, s.ball
	sp := m.sp
	d := s.dir(p.team)
	gx := d * HL
	var mates []*Player
	for _, q := range s.teamPlayers(p.team) {
		if q != p && q.role != "GK" {
			mates = append(mates, q)
		}
	}
	nearest := func(rx, rz float64, filt func(*Player) bool) *Player {
		var best *Player
		bd := math.Inf(1)
		for _, q := range mates {
			if filt != nil && !filt(q) {
				continue
			}
			dd := hyp(q.x-rx, q.z-rz)
			if dd < bd {
				bd, best = dd, q
			}
		}
		return best
	}
	var humanMate *Player
	for _, q := range mates {
		if q.human != "" && q.callT < 3 {
			humanMate = q
			break
		}
	}
	ahead := &pt{clamp(b.x+d*18, -HL+6, HL-6), b.z * 0.4}
	toPt := func(q *Player) *pt {
		if q == nil {
			return nil
		}
		return &pt{q.x, q.z}
	}
	ok := false
	if p.human != "" && forced {
		t := toPt(nearest(b.x, b.z, func(q *Player) bool { return q.human == "" }))
		if t == nil {
			t = ahead
		}
		p.yaw = atan2(t.x-b.x, t.z-b.z)
		typ := "pass"
		if sp.typ == "throw" {
			typ = "throw"
		}
		ok = s.kick(p, typ, 0.55, 0, t, false)
		if !ok && sp.typ != "throw" {
			p.x, p.z = b.x-math.Sin(p.yaw)*0.6, b.z-math.Cos(p.yaw)*0.6
			s.kick(p, "lob", 0.6, 0, t, false)
		}
		return
	}
	switch sp.typ {
	case "kickoff":
		t := nearest(b.x-d*8, b.z, func(q *Player) bool { return (q.x-b.x)*d < 0 })
		if t == nil {
			m.phase, m.phaseT, m.msg = "play", 0, ""
			ok = true
			break
		}
		p.yaw = atan2(t.x-b.x, t.z-b.z)
		ok = s.kick(p, "pass", 0.4, 0, toPt(t), false)
	case "throw":
		t := toPt(humanMate)
		if t == nil {
			t = toPt(nearest(b.x, b.z, nil))
		}
		if t == nil {
			t = ahead
		}
		p.yaw = atan2(t.x-b.x, t.z-b.z)
		ok = s.kick(p, "throw", 0.6, 0, t, false)
	case "corner":
		tz := (s.rand() - 0.5) * 10
		tx := gx - sign(gx)*(6+s.rand()*6)
		p.yaw = atan2(tx-b.x, tz-b.z)
		ok = s.kick(p, "lob", 0.7, -sign(b.z)*sign(gx)*0.5, &pt{tx, tz}, false)
	case "goalkick":
		t := toPt(humanMate)
		if t == nil {
			var best *Player
			bs := math.Inf(-1)
			for _, q := range mates {
				if q.role == "DF" {
					continue
				}
				sc := q.x*d + (s.rand()-0.5)*30
				if sc > bs {
					bs, best = sc, q
				}
			}
			t = toPt(best)
		}
		if t == nil {
			t = ahead
		}
		p.yaw = atan2(t.x-b.x, t.z-b.z)
		ok = s.kick(p, "lob", 0.8, 0, t, false)
	case "penalty":
		side := 1.0
		if s.rand() < 0.5 {
			side = -1
		}
		tz := side * (2.2 + s.rand()*1.1)
		p.yaw = atan2(gx-b.x, tz-b.z)
		p.pitch = 0.04 + s.rand()*0.12
		ok = s.kick(p, "shot", 0.78, 0, nil, false)
	case "freekick":
		dg := hyp(gx-b.x, b.z)
		if dg < 30 {
			side := 1.0
			if s.rand() < 0.5 {
				side = -1
			}
			tz := side * 2.6
			p.yaw = atan2(gx-b.x, tz-b.z) - side*0.07
			p.pitch = 0.16
			ok = s.kick(p, "shot", 0.82, side*0.8, nil, false)
		} else {
			t := toPt(humanMate)
			if t == nil {
				t = toPt(s.bestPassTarget(p, false))
			}
			if t != nil {
				p.yaw = atan2(t.x-b.x, t.z-b.z)
				typ := "pass"
				if hyp(t.x-b.x, t.z-b.z) > 25 {
					typ = "lob"
				}
				ok = s.kick(p, typ, 0.6, 0, t, false)
			}
		}
	}
	if !ok && forced {
		m.phase, m.phaseT, m.msg = "play", 0, ""
	}
}

func (s *Sim) bestPassTarget(p *Player, onlyForward bool) *Player {
	b := s.ball
	d := s.dir(p.team)
	var best *Player
	bs := -1e9
	offX := 1e9
	if s.offsOn {
		offX = math.Max(s.offLine(p.team), b.x*d) + 0.2
	}
	for _, q := range s.teamPlayers(p.team) {
		if q == p || q.role == "GK" || q.downT > 0 || q.x*d > offX {
			continue
		}
		dx, dz := q.x-b.x, q.z-b.z
		dist := hyp(dx, dz)
		if dist < 6 || dist > 40 {
			continue
		}
		prog := dx * d
		if onlyForward && prog < 2 {
			continue
		}
		open := 99.0
		for _, o := range s.players {
			if o.team == p.team || !s.active(o) {
				continue
			}
			t := clamp(((o.x-b.x)*dx+(o.z-b.z)*dz)/(dist*dist), 0, 1)
			px, pz := b.x+dx*t-o.x, b.z+dz*t-o.z
			open = math.Min(open, hyp(px, pz))
		}
		if open < 1.8 {
			continue
		}
		sc := prog*0.8 + math.Min(open, 6)*2 - dist*0.15
		if q.human != "" {
			sc += 4
			if q.callT < 2.5 {
				sc += 40
			}
		}
		if sc > bs {
			bs, best = sc, q
		}
	}
	return best
}

func (s *Sim) aiCarrier(p *Player, dt float64) {
	b := s.ball
	d := s.dir(p.team)
	gx := d * HL
	dGoal := hyp(gx-p.x, -p.z)
	press := 99.0
	for _, o := range s.players {
		if o.team == p.team || !s.active(o) {
			continue
		}
		if dd := hyp(o.x-p.x, o.z-p.z); dd < press {
			press = dd
		}
	}
	if p.think <= 0 {
		p.think = aiBrain(p).think * (0.7 + s.rand()*0.6)
		var humanCall *Player
		for _, q := range s.teamPlayers(p.team) {
			if q.human != "" && q.callT < 1.2 && hyp(q.x-p.x, q.z-p.z) < 40 {
				humanCall = q
				break
			}
		}
		if humanCall != nil {
			p.yaw = atan2(humanCall.x-b.x, humanCall.z-b.z)
			typ := "pass"
			if hyp(humanCall.x-b.x, humanCall.z-b.z) > 28 {
				typ = "lob"
			}
			if s.kick(p, typ, 0.6, 0, &pt{humanCall.x, humanCall.z}, false) {
				humanCall.callT = 9
				return
			}
		}
		one := s.mode == "1v1"
		r1, r2, r3 := 23.0, 14.0, 0.35
		if one {
			r1, r2, r3 = 28, 18, 0.5
		}
		if dGoal < r1 && math.Abs(p.z) < 20 && (dGoal < r2 || s.rand() < r3) {
			side := 1.0
			if s.rand() < 0.5 {
				side = -1
			}
			tz := side * (s.rand() * 3.4)
			p.yaw = atan2(gx-b.x, tz-b.z)
			p.pitch = 0.02 + s.rand()*0.14
			if s.kick(p, "shot", clamp(0.55+dGoal/45, 0.55, 1), (s.rand()-0.5)*0.6, nil, false) {
				return
			}
		}
		if press < 4.5 || s.rand() < 0.12 {
			t := s.bestPassTarget(p, press > 3)
			if t != nil {
				p.yaw = atan2(t.x-b.x, t.z-b.z)
				typ := "pass"
				if hyp(t.x-b.x, t.z-b.z) > 26 {
					typ = "lob"
				}
				if s.kick(p, typ, 0.6, 0, &pt{t.x, t.z}, false) {
					return
				}
			}
		}
		if math.Abs(p.z) > 22 && p.x*d > HL-20 && s.rand() < 0.5 {
			tx := gx - d*(7+s.rand()*5)
			tz := (s.rand() - 0.5) * 8
			p.yaw = atan2(tx-b.x, tz-b.z)
			if s.kick(p, "lob", 0.7, 0, &pt{tx, tz}, false) {
				return
			}
		}
	}
	dx := gx - p.x
	dz := -p.z * 0.2
	if math.Abs(p.z) > 15 {
		dz += -p.z * 0.4
	}
	l := hyp(dx, dz)
	dx /= l
	dz /= l
	for _, o := range s.players {
		if o.team == p.team || !s.active(o) {
			continue
		}
		ox, oz := p.x-o.x, p.z-o.z
		od := hyp(ox, oz)
		if od < 7 && od > 0.01 {
			w := (7 - od) / 7 * 1.4
			dx += ox / od * w
			dz += oz / od * w
		}
	}
	l2 := orf(hyp(dx, dz), 1)
	sp := 6.2
	if press < 5 {
		sp = 7.4
	}
	s.moveTo(p, p.x+dx/l2*5, p.z+dz/l2*5, sp, dt, false)
}

func (s *Sim) aiGK(p *Player, dt float64) {
	b := s.ball
	d := s.dir(p.team)
	if p.rushT > 0 && s.m.phase == "play" && b.held < 0 {
		p.rushT -= dt
		s.moveTo(p, b.x, b.z, 8.2, dt, true)
		return
	}
	gx := -d * HL
	if b.held == p.i {
		p.holdT += dt
		p.vx *= 0.8
		p.vz *= 0.8
		t := s.bestPassTarget(p, false)
		if t == nil {
			for _, q := range s.teamPlayers(p.team) {
				if q.role == "DF" {
					t = q
					break
				}
			}
		}
		if t != nil {
			p.yaw += angDiff(atan2(t.x-p.x, t.z-p.z), p.yaw) * math.Min(1, dt*5)
		}
		if p.holdT > 1.8 && t != nil {
			typ := "throw"
			if hyp(t.x-p.x, t.z-p.z) > 20 {
				typ = "lob"
			}
			s.kick(p, typ, 0.7, 0, &pt{t.x, t.z}, false)
			p.noCtrl = 0.8
		} else if p.holdT > 1.8 {
			tgt := &pt{p.x + d*(28+s.rand()*10), (s.rand() - 0.5) * 24}
			p.yaw = atan2(tgt.x-p.x, tgt.z-p.z)
			s.kick(p, "lob", 0.75, 0, tgt, false)
			p.noCtrl = 0.8
		}
		return
	}
	var tx, tz float64
	vToGoal := 0.0
	if gx-b.x != 0 {
		vToGoal = b.vx / sign(gx-b.x)
	}
	skill := 0.6
	if s.mode == "11" {
		skill = 0.78
	} else if _, ok := small[s.mode]; ok {
		skill = 0.7
	}
	if p.stats != nil {
		skill *= clamp(1+(p.stats.Def+p.stats.Phy-140)*0.004, 0.85, 1.15)
	}
	if vToGoal > 8 && math.Abs(b.x-gx) < 35 {
		t := (p.x - b.x) / b.vx
		zc := b.z + b.vz*math.Max(0, t)
		if math.Abs(zc) < GOAL_HW+1.2 {
			if !p.trk {
				spd := hyp(b.vx, b.vz)
				corner := clamp(math.Abs(zc)/GOAL_HW, 0, 1)
				fast := clamp((spd-12)/16, 0, 1)
				spin := 0.0
				if math.Abs(b.wy) > 6 {
					spin = 0.18
				}
				p.trk, p.reactT = true, 0
				p.guess = (s.rand() - 0.5) * (1.1 - skill) * 3.2 * (0.5 + fast)
				p.beaten = s.rand() < clamp((1-skill)*0.55+corner*corner*0.5*(0.4+fast)+spin, 0.04, 0.85)
			}
			p.reactT += dt
			if p.reactT < 0.36-skill*0.22 {
				p.vx *= 0.85
				p.vz *= 0.85
				return
			}
			zc += p.guess
			tz = clamp(zc, -GOAL_HW, GOAL_HW)
			tx = p.x
			if math.Abs(tz-p.z) > 1.0 && p.dive <= 0 && t < 0.7 {
				p.dive = 0.9
				p.diveSide = sign(tz - p.z)
			}
			sv := 4 + skill*2
			if p.dive > 0 {
				sv = 5.5 + skill*3
			}
			s.moveTo(p, tx, tz, sv, dt, true)
			return
		}
	}
	p.trk, p.beaten = false, false
	bd := hyp(b.x-gx, b.z)
	inBox := math.Abs(b.x-gx) < BOX_D && math.Abs(b.z) < BOX_HW
	loose := b.ctrl < 0 || s.players[b.ctrl].team != p.team
	if inBox && loose && bd < 13 && (b.ctrl < 0 || hyp(b.x-p.x, b.z-p.z) < 6) {
		s.moveTo(p, b.x, b.z, 4.5+skill*3, dt, true)
	} else {
		k := clamp(bd/40, 0.05, 1) * 2.4
		ang := atan2(b.z, (b.x-gx)*d)
		tx = gx + d*math.Cos(ang)*(0.6+k)
		tz = clamp(math.Sin(ang)*(0.6+k)*1.4, -GOAL_HW+0.4, GOAL_HW-0.4)
		s.moveTo(p, tx, tz, 4, dt, true)
	}
}

func r2(v float64) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return 0
	}
	return math.Floor(v*100+0.5) / 100
}

func nilStr(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func (s *Sim) Snapshot() map[string]any {
	ps := make([]any, len(s.players))
	for i, p := range s.players {
		fl := 0
		if p.off {
			fl |= 1
		}
		if p.gone {
			fl |= 2
		}
		ps[i] = []any{r2(p.x), r2(p.z), r2(p.vx), r2(p.vz), r2(p.yaw), r2(p.pitch), r2(p.slideT), r2(p.downT), r2(math.Min(p.kickT, 9)), p.kickType,
			r2(math.Max(0, p.celebrate)), r2(math.Max(0, p.dive)), p.diveSide, fl, p.yellow, nilStr(p.human), p.name, r2(p.stamina), r2(math.Min(p.callT, 9)), p.tp,
			r2(math.Min(p.recvT, 9)), r2(math.Min(p.tackT, 9)), r2(p.fat), p.role}
	}
	b := s.ball
	ls := make([]any, len(s.lines))
	for i, l := range s.lines {
		ls[i] = []any{r2(l.x), r2(l.z), r2(l.vx), r2(math.Max(0, l.flag))}
	}
	var sp any
	if s.m.sp != nil {
		sp = map[string]any{"type": s.m.sp.typ, "team": s.m.sp.team, "taker": s.m.sp.taker, "x": r2(s.m.sp.x), "z": r2(s.m.sp.z)}
	}
	var gi any
	if s.m.goalInfo != nil {
		gi = s.m.goalInfo
	}
	var so any
	if s.m.so != nil {
		so = map[string]any{"g": []int{s.m.so.g[0], s.m.so.g[1]}, "n": []int{s.m.so.n[0], s.m.so.n[1]}, "turn": s.m.so.turn}
	}
	return map[string]any{
		"p": ps,
		"b": []any{r2(b.x), r2(b.y), r2(b.z), r2(b.vx), r2(b.vy), r2(b.vz), r2(b.wx), r2(b.wy), r2(b.wz), b.held, b.ctrl, b.lastTouch},
		"r": []any{r2(s.ref.x), r2(s.ref.z), r2(s.ref.vx), r2(s.ref.vz), r2(s.ref.yaw), s.ref.card, r2(s.ref.cardT), s.ref.point},
		"l": ls,
		"m": map[string]any{"phase": s.m.phase, "phaseT": r2(s.m.phaseT), "score": []int{s.m.score[0], s.m.score[1]}, "clock": math.Floor(s.m.clock), "half": s.m.half, "msg": s.m.msg, "sp": sp, "goalInfo": gi, "so": so},
		"t": s.time,
	}
}
