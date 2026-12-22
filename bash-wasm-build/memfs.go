//go:build js && wasm

package main

import (
	"bytes"
	"context"
	"errors"
	"io"
	"io/fs"
	"os"
	"path"
	"sort"
	"strings"
	"sync"
	"time"

	"mvdan.cc/sh/v3/interp"
)

type memNode struct {
	name    string
	isDir   bool
	mode    fs.FileMode
	data    []byte
	modTime time.Time
}

type memFileInfo struct {
	name    string
	size    int64
	mode    fs.FileMode
	modTime time.Time
	isDir   bool
}

func (fi memFileInfo) Name() string       { return fi.name }
func (fi memFileInfo) Size() int64        { return fi.size }
func (fi memFileInfo) Mode() fs.FileMode  { return fi.mode }
func (fi memFileInfo) ModTime() time.Time { return fi.modTime }
func (fi memFileInfo) IsDir() bool        { return fi.isDir }
func (fi memFileInfo) Sys() any           { return nil }

func (fi memFileInfo) Type() fs.FileMode          { return fi.mode.Type() }
func (fi memFileInfo) Info() (fs.FileInfo, error) { return fi, nil }

type memFS struct {
	mu      sync.RWMutex
	nodes   map[string]*memNode
	tempSeq int
}

func newMemFS(seed map[string]string) *memFS {
	m := &memFS{nodes: make(map[string]*memNode)}
	now := time.Now()
	for _, d := range []string{"/", "/workspace", "/tmp", "/etc", "/home", "/home/learner"} {
		m.nodes[d] = &memNode{name: path.Base(d), isDir: true, mode: fs.ModeDir | 0o755, modTime: now}
	}
	defaults := map[string]string{
		"/workspace/README.txt":   "Welcome to the Learn Bash virtual workspace!\nEdit files, test pipelines, and explore exit codes.\n",
		"/workspace/access.log":   "2026-12-22T10:01:02Z GET /api/users 200 18ms\n2026-12-22T10:01:05Z POST /api/login 401 12ms\n2026-12-22T10:01:09Z GET /api/orders 200 44ms\n2026-12-22T10:01:14Z GET /api/users 500 210ms\n2026-12-22T10:01:20Z GET /health 200 3ms\n2026-12-22T10:01:24Z POST /api/orders 502 185ms\n",
		"/workspace/servers.txt":  "web-01\nweb-02\ndb-primary\ncache-01\n",
		"/workspace/config.json":  "{\"app\":\"learn-bash\",\"port\":8080,\"env\":\"staging\",\"features\":{\"strict\":true}}\n",
		"/workspace/notes.csv":    "id,service,latency_ms,status\n1,auth,14,ok\n2,billing,88,ok\n3,search,312,err\n4,worker,45,ok\n",
		"/etc/hostname":           "bash-sandbox\n",
	}
	for k, v := range defaults {
		m.writeFileLocked(k, []byte(v), 0o644)
	}
	for k, v := range seed {
		if k == "" {
			continue
		}
		full := k
		if !strings.HasPrefix(full, "/") {
			full = "/workspace/" + full
		}
		mode := fs.FileMode(0o644)
		if strings.HasSuffix(full, ".sh") || strings.HasPrefix(v, "#!") {
			mode = 0o755
		}
		m.writeFileLocked(path.Clean(full), []byte(v), mode)
	}
	return m
}

func resolvePath(dir, p string) string {
	if p == "" {
		return path.Clean(dir)
	}
	if strings.HasPrefix(p, "~/") {
		p = "/home/learner/" + strings.TrimPrefix(p, "~/")
	} else if p == "~" {
		p = "/home/learner"
	}
	if !strings.HasPrefix(p, "/") {
		if dir == "" {
			dir = "/workspace"
		}
		p = path.Join(dir, p)
	}
	return path.Clean(p)
}

func (m *memFS) ensureParentDirsLocked(full string) {
	dir := path.Dir(full)
	if dir == "/" || dir == "." {
		return
	}
	parts := strings.Split(strings.TrimPrefix(dir, "/"), "/")
	cur := ""
	now := time.Now()
	for _, part := range parts {
		if part == "" {
			continue
		}
		cur += "/" + part
		if _, ok := m.nodes[cur]; !ok {
			m.nodes[cur] = &memNode{name: part, isDir: true, mode: fs.ModeDir | 0o755, modTime: now}
		}
	}
}

func (m *memFS) writeFileLocked(full string, data []byte, mode fs.FileMode) {
	full = path.Clean(full)
	m.ensureParentDirsLocked(full)
	cp := append([]byte(nil), data...)
	m.nodes[full] = &memNode{
		name:    path.Base(full),
		isDir:   false,
		mode:    mode,
		data:    cp,
		modTime: time.Now(),
	}
}

func (m *memFS) readFile(dir, p string) ([]byte, error) {
	full := resolvePath(dir, p)
	m.mu.RLock()
	defer m.mu.RUnlock()
	n, ok := m.nodes[full]
	if !ok {
		return nil, &os.PathError{Op: "open", Path: p, Err: os.ErrNotExist}
	}
	if n.isDir {
		return nil, &os.PathError{Op: "read", Path: p, Err: errors.New("is a directory")}
	}
	return append([]byte(nil), n.data...), nil
}

func (m *memFS) writeFile(dir, p string, data []byte, mode fs.FileMode) error {
	full := resolvePath(dir, p)
	m.mu.Lock()
	defer m.mu.Unlock()
	if existing, ok := m.nodes[full]; ok && existing.isDir {
		return &os.PathError{Op: "open", Path: p, Err: errors.New("is a directory")}
	}
	m.writeFileLocked(full, data, mode)
	return nil
}

func (m *memFS) stat(dir, p string) (memFileInfo, error) {
	full := resolvePath(dir, p)
	m.mu.RLock()
	defer m.mu.RUnlock()
	n, ok := m.nodes[full]
	if !ok {
		return memFileInfo{}, &os.PathError{Op: "stat", Path: p, Err: os.ErrNotExist}
	}
	return memFileInfo{
		name:    n.name,
		size:    int64(len(n.data)),
		mode:    n.mode,
		modTime: n.modTime,
		isDir:   n.isDir,
	}, nil
}

func (m *memFS) listDir(dir, p string) ([]fs.DirEntry, error) {
	full := resolvePath(dir, p)
	m.mu.RLock()
	defer m.mu.RUnlock()
	n, ok := m.nodes[full]
	if !ok {
		return nil, &os.PathError{Op: "readdir", Path: p, Err: os.ErrNotExist}
	}
	if !n.isDir {
		return nil, &os.PathError{Op: "readdir", Path: p, Err: errors.New("not a directory")}
	}
	prefix := full
	if prefix != "/" {
		prefix += "/"
	}
	var out []fs.DirEntry
	for k, node := range m.nodes {
		if k == full || !strings.HasPrefix(k, prefix) {
			continue
		}
		rest := strings.TrimPrefix(k, prefix)
		if strings.Contains(rest, "/") {
			continue
		}
		out = append(out, memFileInfo{
			name:    node.name,
			size:    int64(len(node.data)),
			mode:    node.mode,
			modTime: node.modTime,
			isDir:   node.isDir,
		})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name() < out[j].Name() })
	return out, nil
}

func (m *memFS) mkdir(dir, p string, parents bool) error {
	full := resolvePath(dir, p)
	m.mu.Lock()
	defer m.mu.Unlock()
	if existing, ok := m.nodes[full]; ok {
		if existing.isDir && parents {
			return nil
		}
		return &os.PathError{Op: "mkdir", Path: p, Err: os.ErrExist}
	}
	parent := path.Dir(full)
	if !parents {
		pNode, ok := m.nodes[parent]
		if !ok || !pNode.isDir {
			return &os.PathError{Op: "mkdir", Path: p, Err: os.ErrNotExist}
		}
	} else {
		m.ensureParentDirsLocked(full)
	}
	m.nodes[full] = &memNode{name: path.Base(full), isDir: true, mode: fs.ModeDir | 0o755, modTime: time.Now()}
	return nil
}

func (m *memFS) remove(dir, p string, recursive, force bool) error {
	full := resolvePath(dir, p)
	if full == "/" || full == "/workspace" {
		return errors.New("cannot remove protected directory")
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	n, ok := m.nodes[full]
	if !ok {
		if force {
			return nil
		}
		return &os.PathError{Op: "remove", Path: p, Err: os.ErrNotExist}
	}
	if n.isDir && !recursive {
		prefix := full + "/"
		for k := range m.nodes {
			if strings.HasPrefix(k, prefix) {
				return &os.PathError{Op: "remove", Path: p, Err: errors.New("directory not empty")}
			}
		}
	}
	delete(m.nodes, full)
	if n.isDir {
		prefix := full + "/"
		for k := range m.nodes {
			if strings.HasPrefix(k, prefix) {
				delete(m.nodes, k)
			}
		}
	}
	return nil
}

func (m *memFS) snapshotWorkspace() []string {
	m.mu.RLock()
	defer m.mu.RUnlock()
	var names []string
	for k, n := range m.nodes {
		if strings.HasPrefix(k, "/workspace/") {
			rel := strings.TrimPrefix(k, "/workspace/")
			if n.isDir {
				rel += "/"
			}
			names = append(names, rel)
		}
	}
	sort.Strings(names)
	return names
}

type memRWCloser struct {
	fs     *memFS
	full   string
	flag   int
	mode   fs.FileMode
	reader *bytes.Reader
	buf    bytes.Buffer
	closed bool
}

func (f *memRWCloser) Read(p []byte) (int, error) {
	if f.reader == nil {
		return 0, io.EOF
	}
	return f.reader.Read(p)
}

func (f *memRWCloser) Write(p []byte) (int, error) {
	return f.buf.Write(p)
}

func (f *memRWCloser) Close() error {
	if f.closed {
		return nil
	}
	f.closed = true
	if f.flag&(os.O_WRONLY|os.O_RDWR) == 0 && f.flag&os.O_CREATE == 0 {
		return nil
	}
	f.fs.mu.Lock()
	defer f.fs.mu.Unlock()
	var final []byte
	if f.flag&os.O_APPEND != 0 {
		if prev, ok := f.fs.nodes[f.full]; ok && !prev.isDir {
			final = append(final, prev.data...)
		}
	}
	final = append(final, f.buf.Bytes()...)
	mode := f.mode
	if mode == 0 {
		mode = 0o644
	}
	if prev, ok := f.fs.nodes[f.full]; ok {
		mode = prev.mode
	}
	f.fs.writeFileLocked(f.full, final, mode)
	return nil
}

func (m *memFS) openHandler() interp.OpenHandlerFunc {
	return func(ctx context.Context, p string, flag int, perm os.FileMode) (io.ReadWriteCloser, error) {
		hc := interp.HandlerCtx(ctx)
		if p == "/dev/null" {
			return &memRWCloser{fs: m, full: "/dev/null", flag: os.O_RDONLY, reader: bytes.NewReader(nil)}, nil
		}
		if p == "/dev/stderr" {
			return nopWriteCloser{hc.Stderr}, nil
		}
		if p == "/dev/stdout" {
			return nopWriteCloser{hc.Stdout}, nil
		}
		full := resolvePath(hc.Dir, p)
		m.mu.Lock()
		defer m.mu.Unlock()
		n, exists := m.nodes[full]
		if exists && n.isDir {
			return nil, &os.PathError{Op: "open", Path: p, Err: errors.New("is a directory")}
		}
		if !exists {
			if flag&os.O_CREATE == 0 {
				return nil, &os.PathError{Op: "open", Path: p, Err: os.ErrNotExist}
			}
			m.writeFileLocked(full, nil, perm)
			n = m.nodes[full]
		} else if flag&os.O_EXCL != 0 && flag&os.O_CREATE != 0 {
			return nil, &os.PathError{Op: "open", Path: p, Err: os.ErrExist}
		}
		var initial []byte
		if flag&os.O_TRUNC == 0 {
			initial = append([]byte(nil), n.data...)
		} else if flag&(os.O_WRONLY|os.O_RDWR) != 0 {
			n.data = nil
		}
		return &memRWCloser{
			fs:     m,
			full:   full,
			flag:   flag,
			mode:   n.mode,
			reader: bytes.NewReader(initial),
		}, nil
	}
}

type nopWriteCloser struct{ w io.Writer }

func (n nopWriteCloser) Read([]byte) (int, error)   { return 0, io.EOF }
func (n nopWriteCloser) Write(p []byte) (int, error) { return n.w.Write(p) }
func (n nopWriteCloser) Close() error                { return nil }

func (m *memFS) statHandler() interp.StatHandlerFunc {
	return func(ctx context.Context, name string, _ bool) (fs.FileInfo, error) {
		hc := interp.HandlerCtx(ctx)
		return m.stat(hc.Dir, name)
	}
}

func (m *memFS) readDirHandler() interp.ReadDirHandlerFunc2 {
	return func(ctx context.Context, p string) ([]fs.DirEntry, error) {
		hc := interp.HandlerCtx(ctx)
		return m.listDir(hc.Dir, p)
	}
}

func (m *memFS) accessHandler() interp.AccessHandlerFunc {
	return func(ctx context.Context, p string, mode interp.AccessMode) error {
		hc := interp.HandlerCtx(ctx)
		fi, err := m.stat(hc.Dir, p)
		if err != nil {
			return err
		}
		if mode&interp.AccessExec != 0 && !fi.IsDir() && fi.Mode()&0o111 == 0 {
			return &os.PathError{Op: "access", Path: p, Err: os.ErrPermission}
		}
		return nil
	}
}
