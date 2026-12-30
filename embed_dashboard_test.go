package zdash

import (
	"context"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

// TestDashboardJS exercises the embedded dashboard's rendering helpers under
// Node with a minimal DOM shim. Skipped when node is not available.
func TestDashboardJS(t *testing.T) {
	t.Parallel()
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node not available")
	}
	script, err := filepath.Abs("testdata/dashboard_test.js")
	if err != nil {
		t.Fatalf("script path: %v", err)
	}
	page, err := filepath.Abs("embed/index.html")
	if err != nil {
		t.Fatalf("page path: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, node, script, page).CombinedOutput()
	if err != nil {
		t.Fatalf("dashboard JS tests failed: %v\n%s", err, out)
	}
}
