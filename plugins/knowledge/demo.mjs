import { once } from "node:events";
import { sandbox } from "./sandbox.mjs";

const port = Number(process.env.PORT ?? 0);
if (!Number.isInteger(port) || port < 0 || port > 65535)
	throw new Error("Invalid PORT");
const demo = await sandbox();
console.log("Demo directory (kept after exit):", demo.home);
console.log(
	"Sign in with the private owner link below. Then open /?app=reta.knowledge.app on the same origin.",
);
const server = demo.start({ port, interactive: true });
for (const signal of ["SIGINT", "SIGTERM"])
	process.once(signal, () => server.kill(signal));
const [code, signal] = await once(server, "exit");
process.exitCode = code ?? (signal === "SIGINT" ? 0 : 1);
