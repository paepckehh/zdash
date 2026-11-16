package main

import (
	"net"
	"net/http/httptest"
	"testing"
)

func TestListenerAddr(t *testing.T) {
	if got := listenerAddr(nil); got != "systemd socket" {
		t.Errorf("listenerAddr(nil) = %q, want \"systemd socket\"", got)
	}

	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	defer ln.Close()
	if got, want := listenerAddr(ln), ln.Addr().String(); got != want {
		t.Errorf("listenerAddr = %q, want %q", got, want)
	}
}

// TestNewMux_Routing pins the route table: the dashboard is served at "/"
// only, while unknown paths answer 404 instead of a 200 with the HTML.
func TestNewMux_Routing(t *testing.T) {
	mux := newMux()
	cases := []struct {
		path, method string
		want         int
	}{
		{"/", "GET", 200},
		{"/nope", "GET", 404},
		{"/index.html", "GET", 404},
		{"/api/nope", "GET", 404},
		{"/", "POST", 405},
	}
	for _, c := range cases {
		req := httptest.NewRequest(c.method, c.path, nil)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		if rec.Code != c.want {
			t.Errorf("%s %s = %d, want %d", c.method, c.path, rec.Code, c.want)
		}
	}
}
