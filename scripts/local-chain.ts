/**
 * Local Elysium simulation for development and e2e tests.
 *
 *  - Starts Anvil with chain ID 99901 (unless one is already running on the port)
 *  - Installs the canonical Multicall3 bytecode (copied from Elysium mainnet)
 *  - Deploys OasisPoolFactory + a pool for the featured Genesis asset using the compiled
 *    Foundry artifacts and Anvil's unlocked dev account (no private keys involved)
 *  - Attaches the pool to the local JSON store and marks it LIVE
 *
 *   pnpm contracts:build && pnpm local:chain
 *   # then, in another terminal:
 *   NEXT_PUBLIC_ELYSIUM_RPC_URL=http://127.0.0.1:8545 pnpm dev
 *
 * NEVER point this at a real network — it refuses to run against anything but localhost.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  getAddress,
  http,
  keccak256,
  parseEther,
  toBytes,
  type Address,
  type Hex,
} from "viem";
import { genesisCatalog } from "../src/content/genesis";
import type { PoolRecord } from "../src/lib/pools/types";

// Scripts and Playwright both run from the repository root.
const root = process.cwd();
export const ANVIL_ACCOUNT = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" as const;

function artifact(file: string, name: string) {
  const path = join(root, "contracts", "out", file, `${name}.json`);
  if (!existsSync(path)) throw new Error(`Missing ${path}. Run \`pnpm contracts:build\` first.`);
  const json = JSON.parse(readFileSync(path, "utf8"));
  return { abi: json.abi, bytecode: json.bytecode.object as Hex };
}

export interface LocalChainOptions {
  rpcUrl?: string;
  storePath?: string;
  /** Pool parameters (HYPE strings) */
  target?: string;
  minimum?: string;
  walletCap?: string;
}

export async function waitForRpc(rpcUrl: string, timeoutMs = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
      });
      if (res.ok) return ((await res.json()) as { result: string }).result;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`RPC ${rpcUrl} did not start`);
}

export function startAnvil(port = 8545): ChildProcess {
  return spawn("anvil", ["--chain-id", "99901", "--port", String(port), "--silent"], { stdio: "ignore" });
}

export async function setupLocalChain(opts: LocalChainOptions = {}) {
  const rpcUrl = opts.rpcUrl ?? "http://127.0.0.1:8545";
  const host = new URL(rpcUrl).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") throw new Error("local-chain only runs against localhost.");

  const chain = defineChain({
    id: 99901,
    name: "Elysium (local)",
    nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
  });
  const publicClient = createPublicClient({ chain, transport: http(rpcUrl) });
  const wallet = createWalletClient({ chain, transport: http(rpcUrl), account: ANVIL_ACCOUNT });

  const chainId = await publicClient.getChainId();
  if (chainId !== 99901) throw new Error(`Expected local chain id 99901, got ${chainId}`);

  // Multicall3 at its canonical address (bytecode copied from Elysium mainnet).
  const multicall = readFileSync(join(root, "e2e", "fixtures", "multicall3.hex"), "utf8").trim() as Hex;
  await publicClient.request({
    method: "anvil_setCode" as never,
    params: ["0xcA11bde05977b3631167028862bE2a173976CA11", multicall] as never,
  });

  const factoryArtifact = artifact("OasisPoolFactory.sol", "OasisPoolFactory");
  const factoryHash = await wallet.deployContract({
    abi: factoryArtifact.abi,
    bytecode: factoryArtifact.bytecode,
    args: [ANVIL_ACCOUNT],
  });
  const factoryReceipt = await publicClient.waitForTransactionReceipt({ hash: factoryHash });
  const factory = getAddress(factoryReceipt.contractAddress!);

  const featured = genesisCatalog.find((p) => p.featured)!;
  const block = await publicClient.getBlock();
  const now = block.timestamp;
  const createHash = await wallet.writeContract({
    address: factory,
    abi: factoryArtifact.abi,
    functionName: "createPool",
    args: [
      {
        assetId: keccak256(toBytes(featured.slug)),
        name: featured.asset.name,
        contributionToken: "0x0000000000000000000000000000000000000000",
        poolTarget: parseEther(opts.target ?? "100"),
        minContribution: parseEther(opts.minimum ?? "0.1"),
        maxContribution: parseEther(opts.walletCap ?? "40"),
        startTime: now - 60n,
        endTime: now + 14n * 86_400n,
        settlementWindow: 30n * 86_400n,
        treasury: "0x000000000000000000000000000000000000dEaD",
        positionMigration: true,
      },
      ANVIL_ACCOUNT,
    ],
  });
  const createReceipt = await publicClient.waitForTransactionReceipt({ hash: createHash });
  const pools = (await publicClient.readContract({
    address: factory,
    abi: factoryArtifact.abi,
    functionName: "poolsForAsset",
    args: [keccak256(toBytes(featured.slug))],
  })) as Address[];
  const pool = getAddress(pools[pools.length - 1]);

  // Attach to the local JSON store.
  const storePath = join(root, opts.storePath ?? ".data/oasis-local.json");
  mkdirSync(dirname(storePath), { recursive: true });
  const data = existsSync(storePath)
    ? JSON.parse(readFileSync(storePath, "utf8"))
    : { version: 1, pools: structuredClone(genesisCatalog), watchlists: [], activity: [], events: [], cursors: {}, audit: [] };
  data.pools = (data.pools as PoolRecord[]).map((p) =>
    p.id === featured.id
      ? {
          ...p,
          contractAddress: pool,
          deploymentBlock: createReceipt.blockNumber.toString(),
          editorialStatus: "LIVE",
          updatedAt: new Date().toISOString(),
        }
      : p,
  );
  data.cursors = {};
  data.events = [];
  data.activity = (data.activity ?? []).filter((a: { txHash?: string }) => !a.txHash);
  writeFileSync(storePath, JSON.stringify(data, null, 2));

  return { rpcUrl, factory, pool, deploymentBlock: createReceipt.blockNumber, storePath };
}

// CLI
if (process.argv[1] && process.argv[1].endsWith("local-chain.ts")) {
  const port = Number(process.env.ANVIL_PORT ?? 8545);
  const rpcUrl = `http://127.0.0.1:${port}`;
  let anvil: ChildProcess | null = null;
  (async () => {
    try {
      await waitForRpc(rpcUrl, 500);
      console.log(`Using running node at ${rpcUrl}`);
    } catch {
      anvil = startAnvil(port);
      await waitForRpc(rpcUrl);
      console.log(`Started Anvil (chain 99901) at ${rpcUrl}`);
    }
    const result = await setupLocalChain({ rpcUrl });
    console.log("Factory:          ", result.factory);
    console.log("Pool (featured):  ", result.pool);
    console.log("Deployment block: ", result.deploymentBlock.toString());
    console.log("Store:            ", result.storePath);
    console.log(`\nRun the app against it:\n  NEXT_PUBLIC_ELYSIUM_RPC_URL=${rpcUrl} pnpm dev`);
    if (anvil) {
      console.log("\nAnvil is running. Press Ctrl+C to stop.");
      process.on("SIGINT", () => {
        anvil?.kill();
        process.exit(0);
      });
    }
  })().catch((error) => {
    console.error(error);
    anvil?.kill();
    process.exit(1);
  });
}
