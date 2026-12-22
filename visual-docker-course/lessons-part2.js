export const chaptersPart2 = [
  {
    n: "04",
    title: "Container Networking & Ports",
    lessons: [
      {
        id: "networks-dns",
        title: "Bridge Networks & Container DNS",
        subtitle: "Containers on a user-defined bridge network resolve each other directly by service name.",
        quiz: {
          q: "Why create a user-defined bridge network instead of using Docker's legacy default `bridge` network?",
          options: [
            "User-defined bridges provide automatic DNS name resolution (e.g. `db:5432`) and network isolation",
            "The default bridge disables TCP",
            "User-defined bridges bypass firewalls"
          ],
          answer: 0,
          explain: "Docker Compose automatically creates an isolated user-defined bridge where containers reach each other by service name."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Use embedded Docker DNS (http://redis:6379) inside compose networks",
            body: "Never hardcode ephemeral container IPs—connect services over a shared Compose network using service hostnames.",
            file: "compose.yaml",
            code: `services:
  api:
    image: acme/api:1.4.0
    environment:
      REDIS_URL: "redis://cache:6379"
    networks:
      - backend
  cache:
    image: redis:7.4-alpine
    networks:
      - backend
networks:
  backend: {}`,
            activeLines: [5, 7, 11],
            runtimeTitle: "Embedded DNS",
            runtimeBadge: "bridge net",
            viz: [
              {
                type: "ptr",
                title: "Service Discovery",
                from: { name: "api", type: "DNS lookup", value: "cache:6379" },
                to: { name: "cache container", type: "172.18.0.3", value: "redis:7.4-alpine ✓", changed: true }
              }
            ],
            stdout: "Compose Config Valid (2 service(s), 1 startup wave(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      },
      {
        id: "expose-publish",
        title: "EXPOSE vs -p Publishing & 0.0.0.0 Bind",
        subtitle: "EXPOSE documents ports only; `-p 127.0.0.1:8080:8080` publishes safely to localhost.",
        quiz: {
          q: "What happens if an app inside Docker listens on `127.0.0.1:8080` instead of `0.0.0.0:8080`?",
          options: [
            "Port forwarding (`-p 8080:8080`) fails to connect from the host because 127.0.0.1 is isolated to the container's loopback interface",
            "Docker maps it to port 80 automatically",
            "It only works on macOS"
          ],
          answer: 0,
          explain: "Containerized servers must listen on 0.0.0.0:<port>, while `-p 127.0.0.1:8080:8080` controls host exposure."
        },
        steps: [
          {
            tag: "WATCH OUT",
            title: "Bind app inside container to 0.0.0.0; bind host -p to 127.0.0.1 for local dev",
            body: "Publishing <code>127.0.0.1:8080:8080</code> prevents exposing local dev DBs/APIs onto public Wi-Fi LAN interfaces.",
            file: "compose.yaml",
            code: `services:
  db:
    image: postgres:16-alpine
    ports:
      - "127.0.0.1:5432:5432"
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_pw`,
            activeLines: [4, 5],
            okLines: [5],
            runtimeTitle: "Port Binding",
            runtimeBadge: "127.0.0.1",
            viz: [
              {
                type: "flow",
                title: "Loopback Isolation",
                nodes: [
                  { label: "host 127.0.0.1:5432", state: "done" },
                  { label: "docker proxy", state: "active" },
                  { label: "container 0.0.0.0:5432", state: "done" }
                ]
              }
            ],
            stdout: "Compose Config Valid (1 service(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "05",
    title: "Storage, Volumes & Read-OnlyFS",
    lessons: [
      {
        id: "volumes-mounts",
        title: "Named Volumes vs Bind Mounts vs tmpfs",
        subtitle: "Persist databases safely in named volumes, share dev code with bind mounts, and keep secrets in RAM.",
        quiz: {
          q: "Which mount type keeps temporary scratch files or sockets purely in RAM without touching host disk?",
          options: [
            "tmpfs mount",
            "Named volume",
            "Bind mount"
          ],
          answer: 0,
          explain: "tmpfs mounts reside in host memory only and vanish immediately when the container stops."
        },
        steps: [
          {
            tag: "CONCEPT",
            title: "Use named volumes for databases so permissions & upgrades stay managed",
            body: "<code>volumes: pgdata:/var/lib/postgresql/data</code> survives <code>docker compose down</code> (without <code>-v</code>) and container recreations.",
            file: "compose.yaml",
            code: `services:
  postgres:
    image: postgres:16-alpine
    volumes:
      - pgdata:/var/lib/postgresql/data
volumes:
  pgdata: {}`,
            activeLines: [4, 5, 6, 7],
            runtimeTitle: "Storage Mounts",
            runtimeBadge: "named volume",
            viz: [
              {
                type: "map",
                title: "Mount Types",
                entries: [
                  { k: "Named volume", v: "DB state (managed, survives recreate)", state: "ok" },
                  { k: "Bind mount", v: "./src:/app/src (live dev sync)", state: "new" },
                  { k: "tmpfs", v: "/tmp in RAM (fast, cleared on stop)", state: "changed" }
                ]
              }
            ],
            stdout: "Compose Config Valid (1 service(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      },
      {
        id: "read-only-rootfs",
        title: "Read-Only Root Filesystems (--read-only)",
        subtitle: "Block runtime binary tampering by mounting / read-only with an explicit tmpfs /tmp.",
        quiz: {
          q: "Why pair `read_only: true` with `tmpfs: [/tmp]` on stateless production containers?",
          options: [
            "Prevents attackers from writing/modifying binaries on / while letting apps create legitimate scratch files in /tmp",
            "Disables all network ports",
            "Deletes volumes on restart"
          ],
          answer: 0,
          explain: "Immutable root filesystems prevent persistence of dropped binaries or web shells during exploits."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Combine read_only: true + tmpfs: /tmp + non-root user",
            body: "Stateless APIs rarely need to modify `/usr` or `/app` at runtime—lock `/` down cleanly.",
            file: "compose.yaml",
            code: `services:
  api:
    image: acme/api:1.4.0
    user: "10001:10001"
    read_only: true
    tmpfs:
      - /tmp
    cap_drop:
      - ALL`,
            activeLines: [4, 5, 6, 8, 9],
            okLines: [5],
            runtimeTitle: "Immutable ContainerFS",
            runtimeBadge: "read_only",
            viz: [
              {
                type: "mem",
                title: "Runtime Guarantees",
                items: [
                  { name: "/ (rootfs)", type: "read-only", value: "immutable ✓", state: "ok" },
                  { name: "/tmp", type: "tmpfs", value: "RAM scratch", state: "new" },
                  { name: "capabilities", type: "ALL dropped", value: "least privilege ✓", state: "ok" }
                ]
              }
            ],
            stdout: "Compose Config Valid (1 service(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      }
    ]
  },
  {
    n: "06",
    title: "Docker Compose Stacks",
    lessons: [
      {
        id: "compose-basics",
        title: "Multi-Service compose.yaml Wiring",
        subtitle: "Define reproducible local and staging environments in one declarative YAML file.",
        quiz: {
          q: "Why does `docker compose up -d` avoid manual `--network` and `-p` bash scripts?",
          options: [
            "Compose provisions shared networks, volumes, healthchecks, and env wiring consistently across every machine",
            "Compose runs without Docker Engine",
            "Compose skips image pulls"
          ],
          answer: 0,
          explain: "Declarative Compose files eliminate 'works on my laptop' docker run flag drift."
        },
        steps: [
          {
            tag: "CODE",
            title: "Wire api + postgres cleanly inside compose.yaml",
            body: "Click <b>▶ Build</b> to validate the Compose YAML and inspect startup waves.",
            file: "compose.yaml",
            code: `services:
  db:
    image: postgres:16-alpine
    volumes:
      - db_data:/var/lib/postgresql/data
  api:
    image: acme/api:1.4.0
    ports:
      - "8080:8080"
    depends_on:
      - db
volumes:
  db_data: {}`,
            activeLines: [2, 6, 10],
            runtimeTitle: "Service Graph",
            runtimeBadge: "compose",
            viz: [
              {
                type: "lanes",
                title: "Startup Waves",
                lanes: [
                  { name: "Wave 1", blocks: [{ label: "db (postgres:16-alpine)", tone: "a" }] },
                  { name: "Wave 2", blocks: [{ label: "api (waits=db)", tone: "ok" }] }
                ]
              }
            ],
            stdout: "Compose Config Valid (2 service(s), 2 startup wave(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      },
      {
        id: "compose-health",
        title: "depends_on + condition: service_healthy",
        subtitle: "Wait until Postgres/Redis actually accepts queries—not just until PID 1 starts.",
        quiz: {
          q: "Why is bare `depends_on: [db]` insufficient to guarantee Postgres is ready for migrations?",
          options: [
            "Bare depends_on only waits for the container process to start, not for Postgres to initialize and listen on port 5432",
            "depends_on starts db after api",
            "Postgres refuses connections under Docker"
          ],
          answer: 0,
          explain: "Pair a service healthcheck (`pg_isready`) with `condition: service_healthy` so dependent apps wait until readiness passes."
        },
        steps: [
          {
            tag: "PATTERN",
            title: "Notice our WASM Compose validator warns if service_healthy has no healthcheck!",
            body: "Try deleting the <code>healthcheck:</code> block on <code>db</code> and clicking <b>▶ Build</b> to see our validator catch the missing readiness probe.",
            file: "compose.yaml",
            code: `services:
  db:
    image: postgres:16-alpine
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app"]
      interval: 5s
      timeout: 3s
      retries: 5
  api:
    image: acme/api:1.4.0
    depends_on:
      db:
        condition: service_healthy`,
            activeLines: [4, 5, 11, 13],
            okLines: [5, 13],
            runtimeTitle: "Readiness Gate",
            runtimeBadge: "service_healthy",
            viz: [
              {
                type: "flow",
                title: "Boot Sequence",
                nodes: [
                  { label: "db starting", state: "done" },
                  { label: "pg_isready == 0", state: "active" },
                  { label: "start api ✓", state: "done" }
                ]
              }
            ],
            stdout: "Compose Config Valid (2 service(s), 2 startup wave(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      },
      {
        id: "compose-profiles",
        title: "Compose Profiles & Override Files",
        subtitle: "Keep optional debug tools (Adminer, Prometheus) disabled until --profile debug is passed.",
        quiz: {
          q: "How do Compose `profiles:` help keep local dev fast?",
          options: [
            "Heavy optional tools only boot when explicitly requested via `docker compose --profile <name> up`",
            "Profiles delete unused volumes",
            "Profiles compile multi-arch images"
          ],
          answer: 0,
          explain: "Assign optional UI tools or seeders to profiles so core `docker compose up` starts quickly."
        },
        steps: [
          {
            tag: "CODE",
            title: "Isolate optional inspection tools behind profiles",
            body: "Core services without <code>profiles</code> start every time; profiled services remain dormant unless activated.",
            file: "compose.yaml",
            code: `services:
  api:
    image: acme/api:1.4.0
  adminer:
    image: adminer:4.8.1
    profiles: ["debug"]
    ports: ["8081:8080"]`,
            activeLines: [5, 6],
            runtimeTitle: "Active Profiles",
            runtimeBadge: "profiles",
            viz: [
              {
                type: "mem",
                title: "Service Activation",
                items: [
                  { name: "api", type: "always on", value: "runs on default `up`", state: "ok" },
                  { name: "adminer", type: "profile: debug", value: "runs with `--profile debug`", state: "new" }
                ]
              }
            ],
            stdout: "Compose Config Valid (2 service(s), 1 startup wave(s))\n",
            status: { text: "compose ok", tone: "ok" }
          }
        ]
      }
    ]
  }
];
