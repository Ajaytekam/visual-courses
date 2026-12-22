import { mountShell } from "../shared/shell-ui.js";

mountShell({
  id: "docker",
  badge: "dkr",
  title: "Docker Interactive Shell",
  subtitle: "BuildKit AST + Compose YAML WASM + vi/nano",
  courseDir: "visual-docker-course",
  workerUrl: "./worker.js",
  defaultNewFile: "Dockerfile",
  banner:
    "Docker Sandbox (BuildKit AST + yaml.v3 Go WASM). Starter Dockerfile & compose.yaml preloaded.\nTry: docker build -t api:v1 . && docker run -d -p 8080:8080 --name api api:v1 && docker ps",
  quickCommands: [
    "docker build -t api:v1 .",
    "docker images",
    "docker run -d -p 8080:8080 --name web api:v1",
    "docker ps",
    "docker compose up",
    "vi Dockerfile",
    "nano compose.yaml",
    "help"
  ],
  autocomplete: ["docker", "docker-compose", "build", "images", "run", "ps", "stop", "rm", "logs", "compose"],
  lessonModules: [
    "../../visual-docker-course/lessons-part1.js",
    "../../visual-docker-course/lessons-part2.js",
    "../../visual-docker-course/lessons-prod.js",
    "../../visual-docker-course/lessons-eco.js",
    "../../visual-docker-course/lessons-projects.js"
  ],
  runHint: (files) => {
    if (files.some((f) => f === "Dockerfile")) return "docker build -t app:v1 .";
    if (files.some((f) => f.endsWith(".yaml") || f.endsWith(".yml"))) return "docker compose config";
    return "ls -la";
  }
});
