package main

import (
	"bufio"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"errors"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

const wsGUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

type WSConn struct {
	c      net.Conn
	r      *bufio.Reader
	out    chan []byte
	closed chan struct{}
	once   sync.Once
}

func upgrade(w http.ResponseWriter, r *http.Request) (*WSConn, error) {
	if !strings.EqualFold(r.Header.Get("Upgrade"), "websocket") || !strings.Contains(strings.ToLower(r.Header.Get("Connection")), "upgrade") {
		return nil, errors.New("not websocket")
	}
	key := r.Header.Get("Sec-WebSocket-Key")
	if key == "" {
		return nil, errors.New("no key")
	}
	hj, ok := w.(http.Hijacker)
	if !ok {
		return nil, errors.New("no hijack")
	}
	c, brw, err := hj.Hijack()
	if err != nil {
		return nil, err
	}
	h := sha1.Sum([]byte(key + wsGUID))
	resp := "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + base64.StdEncoding.EncodeToString(h[:]) + "\r\n\r\n"
	if _, err := c.Write([]byte(resp)); err != nil {
		c.Close()
		return nil, err
	}
	if tc, ok := c.(*net.TCPConn); ok {
		tc.SetNoDelay(true)
	}
	ws := &WSConn{c: c, r: brw.Reader, out: make(chan []byte, 32), closed: make(chan struct{})}
	go ws.writer()
	return ws, nil
}

func frame(op byte, p []byte) []byte {
	n := len(p)
	var h []byte
	switch {
	case n < 126:
		h = []byte{0x80 | op, byte(n)}
	case n < 65536:
		h = []byte{0x80 | op, 126, byte(n >> 8), byte(n)}
	default:
		h = make([]byte, 10)
		h[0], h[1] = 0x80|op, 127
		binary.BigEndian.PutUint64(h[2:], uint64(n))
	}
	return append(h, p...)
}

func (ws *WSConn) writer() {
	for {
		select {
		case m := <-ws.out:
			ws.c.SetWriteDeadline(time.Now().Add(5 * time.Second))
			if _, err := ws.c.Write(m); err != nil {
				ws.Close()
				return
			}
		case <-ws.closed:
			return
		}
	}
}

func (ws *WSConn) Send(text []byte) bool {
	select {
	case <-ws.closed:
		return false
	default:
	}
	select {
	case ws.out <- frame(1, text):
		return true
	default:
		return false
	}
}

func (ws *WSConn) Close() {
	ws.once.Do(func() {
		close(ws.closed)
		ws.c.SetWriteDeadline(time.Now().Add(time.Second))
		ws.c.Write(frame(8, nil))
		ws.c.Close()
	})
}

func (ws *WSConn) Read(max int) ([]byte, error) {
	var msg []byte
	for {
		ws.c.SetReadDeadline(time.Now().Add(60 * time.Second))
		var h [2]byte
		if _, err := io.ReadFull(ws.r, h[:]); err != nil {
			return nil, err
		}
		fin, op, masked := h[0]&0x80 != 0, h[0]&0x0f, h[1]&0x80 != 0
		n := uint64(h[1] & 0x7f)
		if n == 126 {
			var e [2]byte
			if _, err := io.ReadFull(ws.r, e[:]); err != nil {
				return nil, err
			}
			n = uint64(binary.BigEndian.Uint16(e[:]))
		} else if n == 127 {
			var e [8]byte
			if _, err := io.ReadFull(ws.r, e[:]); err != nil {
				return nil, err
			}
			n = binary.BigEndian.Uint64(e[:])
		}
		if n > uint64(max) || len(msg)+int(n) > max {
			return nil, errors.New("too big")
		}
		var mk [4]byte
		if masked {
			if _, err := io.ReadFull(ws.r, mk[:]); err != nil {
				return nil, err
			}
		}
		p := make([]byte, n)
		if _, err := io.ReadFull(ws.r, p); err != nil {
			return nil, err
		}
		if masked {
			for i := range p {
				p[i] ^= mk[i&3]
			}
		}
		switch op {
		case 8:
			return nil, io.EOF
		case 9:
			select {
			case ws.out <- frame(10, p):
			default:
			}
			continue
		case 10:
			continue
		}
		msg = append(msg, p...)
		if fin {
			return msg, nil
		}
	}
}
