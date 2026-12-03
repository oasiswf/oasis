import { rmSync } from "node:fs";
import { join } from "node:path";
import { setupLocalChain, startAnvil, waitForRpc } from "../scripts/local-chain";

/** Starts Anvil (chain 99901), deploys the Oasis factory + featured pool and attaches it to the e2e store. */
export default async function globalSetup() {
  const anvil = startAnvil(8546);
  await waitForRpc("http://127.0.0.1:8546");
  rmSync(join(__dirname, "..", ".data", "e2e-store.json"), { force: true });
  const result = await setupLocalChain({
    rpcUrl: "http://127.0.0.1:8546",
    storePath: ".data/e2e-store.json",
    target: "100",
    minimum: "0.1",
    walletCap: "40",
  });
  process.env.E2E_POOL_ADDRESS = result.pool;
  return async () => {
    anvil.kill();
  };
}
