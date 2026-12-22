import { mountShell } from "../shared/shell-ui.js";

mountShell({
  id: "bash",
  badge: "$_",
  title: "Bash Interactive Shell",
  subtitle: "mvdan.cc/sh/v3 WASM + MemFS + vi/nano",
  courseDir: "visual-bash-course",
  workerUrl: "./worker.js",
  defaultNewFile: "script.sh",
  banner:
    "Bash Sandbox (mvdan.cc/sh/v3 Go WASM). Persistent CWD, env vars, MemFS, vi & nano.\nLoad any lesson top-right, or try: ls -la | cat config.json | vi hello.sh",
  quickCommands: [
    "ls -la",
    "grep 500 access.log",
    "jq .app config.json",
    "vi script.sh",
    "nano notes.txt",
    "help"
  ],
  autocomplete: [
    "bash", "sh", "grep", "sed", "awk", "jq", "head", "tail", "wc",
    "sort", "uniq", "cut", "tr", "find", "chmod", "sha256sum", "base64", "export", "env"
  ],
  lessonModules: [
    "../../visual-bash-course/lessons-part1.js",
    "../../visual-bash-course/lessons-part2.js",
    "../../visual-bash-course/lessons-prod.js",
    "../../visual-bash-course/lessons-posix.js",
    "../../visual-bash-course/lessons-projects.js"
  ],
  runHint: (files) => {
    const sh = files.find((f) => f.endsWith(".sh"));
    return sh ? `bash ${sh}` : "ls -la";
  }
});
