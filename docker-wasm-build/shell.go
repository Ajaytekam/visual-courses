//go:build js && wasm

package main

import (
	"fmt"
	"sort"
	"strings"
)

type simImage struct {
	Tag      string
	ID       string
	SizeMB   int
	Stages   int
	Warnings int
}

type simContainer struct {
	ID     string
	Name   string
	Image  string
	Ports  string
	Status string
}

func defaultShellFiles() map[string]string {
	return map[string]string{
		"Dockerfile": `FROM golang:1.25-alpine AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api

FROM gcr.io/distroless/static:nonroot
COPY --from=builder /out/api /api
EXPOSE 8080
USER 65532:65532
ENTRYPOINT ["/api"]
`,
		"compose.yaml": `services:
  api:
    build: .
    ports:
      - "8080:8080"
    depends_on:
      db:
        condition: service_healthy
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD: dev
    healthcheck:
      test: ["CMD-SHELL", "pg_isready"]
      interval: 5s
`,
	}
}

func toolHelpText() string {
	return `Docker Interactive Shell (BuildKit AST + Compose YAML + MemFS):
  docker build [-t tag] [-f Dockerfile] [.]   Build & lint Dockerfile in MemFS
  docker images                               List locally built images
  docker run [-d] [-p h:c] [--name n] <img >  Run a container from built image
  docker ps [-a]                              List running/stopped containers
  docker stop / rm / logs <name>              Manage containers
  docker compose [-f compose.yaml] up|ps|down|config   Manage Compose stacks`
}

func dockerImagesMap(s *miniShell) map[string]simImage {
	if raw, ok := s.state["images"].(map[string]simImage); ok {
		return raw
	}
	m := map[string]simImage{}
	s.state["images"] = m
	return m
}

func dockerContainersMap(s *miniShell) map[string]simContainer {
	if raw, ok := s.state["containers"].(map[string]simContainer); ok {
		return raw
	}
	m := map[string]simContainer{}
	s.state["containers"] = m
	return m
}

func execToolCmd(s *miniShell, args []string, out, errOut *strings.Builder) (bool, int) {
	if args[0] != "docker" && args[0] != "docker-compose" {
		return false, 0
	}
	rest := args[1:]
	if args[0] == "docker-compose" {
		rest = append([]string{"compose"}, rest...)
	}
	if len(rest) == 0 {
		out.WriteString(toolHelpText() + "\n")
		return true, 0
	}

	sub := rest[0]
	subArgs := rest[1:]

	switch sub {
	case "--version", "-v", "version":
		fmt.Fprintln(out, "Docker version 27.3.1 (BuildKit WASM Engine)")
		return true, 0
	case "build":
		tag := "app:latest"
		dfPath := "Dockerfile"
		for i := 0; i < len(subArgs); i++ {
			if (subArgs[i] == "-t" || subArgs[i] == "--tag") && i+1 < len(subArgs) {
				tag = subArgs[i+1]
				i++
			} else if (subArgs[i] == "-f" || subArgs[i] == "--file") && i+1 < len(subArgs) {
				dfPath = subArgs[i+1]
				i++
			}
		}
		src, ok := s.files[s.resolveLocked(dfPath)]
		if !ok {
			fmt.Fprintf(errOut, "ERROR: failed to read %s: open %s: no such file\n", dfPath, dfPath)
			return true, 1
		}
		res := analyzeDockerfile(src, s.cwdFilesLocked())
		if res.ExitCode != 0 {
			errOut.WriteString(res.Stderr)
			return true, res.ExitCode
		}
		out.WriteString(res.Stdout)
		imgs := dockerImagesMap(s)
		imgs[tag] = simImage{Tag: tag, ID: fmt.Sprintf("sha256:%04x", len(src)+len(imgs)+1), SizeMB: 22, Stages: res.Stages, Warnings: res.Warnings}
		fmt.Fprintf(out, "\nSuccessfully built & tagged %s\n", tag)
		return true, 0

	case "images":
		imgs := dockerImagesMap(s)
		fmt.Fprintf(out, "%-24s %-14s %-8s %s\n", "REPOSITORY:TAG", "IMAGE ID", "STAGES", "LINT WARNINGS")
		var keys []string
		for k := range imgs {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			im := imgs[k]
			fmt.Fprintf(out, "%-24s %-14s %-8d %d\n", im.Tag, im.ID, im.Stages, im.Warnings)
		}
		return true, 0

	case "run":
		name := ""
		ports := ""
		img := ""
		for i := 0; i < len(subArgs); i++ {
			a := subArgs[i]
			if a == "--name" && i+1 < len(subArgs) {
				name = subArgs[i+1]
				i++
			} else if a == "-p" && i+1 < len(subArgs) {
				ports = subArgs[i+1]
				i++
			} else if (a == "-e" || a == "-v") && i+1 < len(subArgs) {
				i++
			} else if !strings.HasPrefix(a, "-") && img == "" {
				img = a
			}
		}
		if img == "" {
			fmt.Fprintln(errOut, "docker run: requires at least 1 argument (<image>)")
			return true, 1
		}
		ctrs := dockerContainersMap(s)
		if name == "" {
			name = fmt.Sprintf("ctr_%d", len(ctrs)+1)
		}
		id := fmt.Sprintf("c%07x", len(ctrs)+41)
		ctrs[name] = simContainer{ID: id, Name: name, Image: img, Ports: ports, Status: "Up 2 seconds"}
		fmt.Fprintf(out, "%s\nStarted container %q (%s)\n", id, name, img)
		return true, 0

	case "ps":
		ctrs := dockerContainersMap(s)
		fmt.Fprintf(out, "%-12s %-22s %-14s %-14s %s\n", "CONTAINER ID", "IMAGE", "STATUS", "PORTS", "NAMES")
		var keys []string
		for k := range ctrs {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			c := ctrs[k]
			fmt.Fprintf(out, "%-12s %-22s %-14s %-14s %s\n", c.ID, c.Image, c.Status, c.Ports, c.Name)
		}
		return true, 0

	case "stop", "rm":
		if len(subArgs) == 0 {
			fmt.Fprintf(errOut, "docker %s: missing container name\n", sub)
			return true, 1
		}
		ctrs := dockerContainersMap(s)
		target := subArgs[0]
		if c, ok := ctrs[target]; ok {
			if sub == "stop" {
				c.Status = "Exited (0)"
				ctrs[target] = c
			} else {
				delete(ctrs, target)
			}
			fmt.Fprintln(out, target)
			return true, 0
		}
		fmt.Fprintf(errOut, "Error response from daemon: No such container: %s\n", target)
		return true, 1

	case "logs":
		if len(subArgs) == 0 {
			fmt.Fprintln(errOut, "docker logs: missing container name")
			return true, 1
		}
		fmt.Fprintf(out, "[%s] listening on :8080 (healthy)\n", subArgs[0])
		return true, 0

	case "compose":
		file := "compose.yaml"
		var rem []string
		for i := 0; i < len(subArgs); i++ {
			if subArgs[i] == "-f" && i+1 < len(subArgs) {
				file = subArgs[i+1]
				i++
			} else {
				rem = append(rem, subArgs[i])
			}
		}
		if _, ok := s.files[s.resolveLocked(file)]; !ok {
			if _, okAlt := s.files[s.resolveLocked("docker-compose.yml")]; okAlt {
				file = "docker-compose.yml"
			}
		}
		src, ok := s.files[s.resolveLocked(file)]
		if !ok {
			fmt.Fprintf(errOut, "no configuration file provided: %s not found\n", file)
			return true, 1
		}
		res := analyzeCompose(src)
		if res.ExitCode != 0 {
			errOut.WriteString(res.Stderr)
			return true, res.ExitCode
		}
		action := "config"
		if len(rem) > 0 {
			action = rem[0]
		}
		out.WriteString(res.Stdout)
		if action == "up" {
			fmt.Fprintf(out, "\n[+] Running %d service container(s) cleanly\n", res.Stages)
		} else if action == "down" {
			fmt.Fprintln(out, "\n[+] Stopped and removed Compose network & containers")
		}
		return true, 0
	}

	fmt.Fprintf(errOut, "docker: '%s' is not supported in browser sandbox (type 'help')\n", sub)
	return true, 1
}
