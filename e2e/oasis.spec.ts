import { expect, test, type Page } from "@playwright/test";
import { encodeFunctionData } from "viem";
import { oasisPoolAbi } from "../src/lib/contracts/abi.generated";
import { encodeKit, generateSeed } from "../src/lib/pq/kit";

const RPC = "http://127.0.0.1:8546";
const SHORT = "0xf39F...2266";

async function rpc(method: string, params: unknown[] = []) {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  return ((await res.json()) as { result: unknown }).result;
}

async function connectMockWallet(page: Page) {
  await page.getByRole("banner").getByRole("button", { name: "Connect Wallet" }).click();
  const dialog = page.getByRole("dialog", { name: "Connect wallet" });
  await dialog.getByRole("button", { name: /Mock Connector/ }).click();
  await expect(page.getByRole("banner").getByRole("button", { name: new RegExp(SHORT.replace(/\./g, "\\.")) })).toBeVisible();
}

function contributionCard(page: Page) {
  return page.locator("#contribute");
}

test.describe.serial("Oasis × Elysium primary flows", () => {
  test("home loads with ticker, genesis lots and the market", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Oasis — The market for rare assets on Elysium/);
    await expect(page.getByRole("heading", { level: 1, name: "The market for rare ownership." })).toBeVisible();
    const lots = page.locator("section[aria-labelledby='genesis-heading'] [data-testid='asset-card']");
    await expect(lots).toHaveCount(4);
    // Live state and progress come from the pool contract on the local Elysium chain.
    await expect(lots.first().getByText("Live")).toBeVisible();
    await expect(lots.first().getByText("0% committed")).toBeVisible();
    await expect(page.getByLabel("Oasis market ticker")).toContainText("ROLEX DAYTONA PANDA", { ignoreCase: true });
    await expect(page.getByTestId("market-table").locator("tbody tr")).toHaveCount(4);
    await expect(page.locator("body")).not.toContainText(/robinhood/i);
  });

  test("market filters, searches and shows locked lots", async ({ page }) => {
    await page.goto("/pools");
    await expect(page.getByRole("heading", { level: 1, name: /Oasis Market/ })).toBeVisible();
    const rows = page.getByTestId("market-table").locator("tbody tr");
    await expect(rows).toHaveCount(4);
    await page.getByRole("tab", { name: "Watches" }).click();
    await expect(rows).toHaveCount(2);
    await page.getByRole("tab", { name: "All" }).click();
    await page.getByRole("button", { name: "Locked", exact: true }).click();
    await expect(rows).toHaveCount(3);
    await page.getByRole("button", { name: "All", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search market" }).fill("birkin");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("Hermès Birkin 25");
    await rows.first().click();
    await expect(page).toHaveURL(/\/drops\/hermes-birkin-25$/);
  });

  test("locked drop hides pool terms", async ({ page }) => {
    await page.goto("/drops/hermes-birkin-25");
    await expect(page.getByRole("heading", { level: 1, name: "Hermès Birkin 25" })).toBeVisible();
    await expect(page.getByText("Locked lot").first()).toBeVisible();
    await expect(page.getByText("The full thesis, terms and documents publish when this lot unlocks.")).toBeVisible();
    const html = await page.content();
    expect(html).not.toContain("targetAmount\":\"");
  });

  test("connect, switch to Elysium, contribute, track in portfolio, watchlist, disconnect, reconnect", async ({ page }) => {
    await page.goto("/drops/rolex-daytona-panda");
    await expect(page.getByRole("heading", { level: 1, name: "Rolex Daytona Panda" })).toBeVisible();
    const card = contributionCard(page);
    await expect(page.getByText("100 HYPE").first()).toBeVisible();
    await expect(card.getByRole("button", { name: "Connect Wallet" })).toBeVisible();

    // Connect the mocked wallet — it starts on the wrong network.
    await connectMockWallet(page);
    await expect(card.getByRole("button", { name: "Switch to Elysium" })).toBeVisible();

    // Switch to Elysium.
    await card.getByRole("button", { name: "Switch to Elysium" }).click();
    await expect(card.getByRole("button", { name: "Contribute" })).toBeDisabled();

    // Validation before any transaction.
    const amount = card.getByLabel("Contribution amount");
    await amount.fill("0.05");
    await expect(card.getByText("Contribution is below the minimum.")).toBeVisible();
    await amount.fill("50");
    await expect(card.getByText("This would exceed the per-wallet limit.")).toBeVisible();

    // Contribute 0.5 HYPE — a real contract call on the local chain. Hold mining to observe "pending".
    await card.getByRole("button", { name: "0.5", exact: true }).click();
    await rpc("evm_setAutomine", [false]);
    await card.getByRole("button", { name: "Contribute" }).click();
    await expect(card.getByText("Transaction submitted — waiting for confirmation")).toBeVisible();
    await expect(card.getByTestId("tx-link")).toHaveAttribute("href", /https:\/\/elysium\.kinetiq\.xyz\/tx\/0x[0-9a-f]{64}/);
    await rpc("evm_mine");
    await rpc("evm_setAutomine", [true]);
    await expect(card.getByText("Contribution confirmed").first()).toBeVisible();

    // Contract state refreshed.
    await expect(page.getByText("0.5% COMMITTED").first()).toBeVisible();
    await expect(card.getByText("Your position")).toBeVisible();
    await expect(card.getByText("Estimated pool share")).toBeVisible();
    await expect(card.getByText("100.00%")).toBeVisible();

    // Watchlist (one-time wallet signature, persisted server-side against the wallet).
    await card.getByRole("button", { name: "Add to Watchlist" }).click();
    await expect(card.getByRole("button", { name: "On your watchlist" })).toBeVisible();

    // Portfolio via the wallet menu.
    await page.getByRole("banner").getByRole("button", { name: new RegExp(SHORT.replace(/\./g, "\\.")) }).click();
    await page.getByRole("menuitem", { name: "Portfolio" }).click();
    await expect(page).toHaveURL(/\/portfolio$/);
    await expect(page.getByTestId("total-contributed")).toHaveText("0.5 HYPE");
    const position = page.getByTestId("position-row");
    await expect(position).toHaveCount(1);
    await expect(position).toContainText("Rolex Daytona Panda");
    await expect(position).toContainText("0.5 HYPE");
    await expect(page.getByTestId("activity-list")).toContainText("Contribution");
    await expect(page.getByTestId("watchlist")).toContainText("Rolex Daytona Panda");

    // Disconnect clears private wallet state.
    await page.getByRole("banner").getByRole("button", { name: new RegExp(SHORT.replace(/\./g, "\\.")) }).click();
    await page.getByRole("menuitem", { name: "Disconnect" }).click();
    await expect(page.getByRole("banner").getByRole("button", { name: "Connect Wallet" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Connect to view your portfolio" })).toBeVisible();
    await expect(page.getByTestId("watchlist")).toHaveCount(0);

    // Reconnect: positions come back from the chain, watchlist from the wallet session.
    await connectMockWallet(page);
    await expect(page.getByTestId("position-row")).toContainText("0.5 HYPE");
    await expect(page.getByTestId("watchlist")).toContainText("Rolex Daytona Panda");
  });

  test("quantum shield: enable, reject wrong kit, move position with the recovery kit", async ({ page }) => {
    await page.goto("/portfolio");
    await connectMockWallet(page);
    await page.getByRole("button", { name: "Switch to Elysium" }).first().click();

    // Enable the shield on the Rolex position.
    const panel = page.locator("#quantum");
    await expect(panel.getByTestId("shield-list")).toContainText("Not shielded");
    await expect(panel.getByTestId("exposure")).toContainText("public key is visible onchain");
    await panel.getByRole("button", { name: /Shield position/ }).click();
    const dialog = page.getByRole("dialog", { name: "Enable Quantum Shield" });
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Continue" }).click();
    const kit = (await dialog.getByTestId("recovery-kit").textContent())!.trim();
    expect(kit).toMatch(/^OQS1-/);
    await dialog.getByRole("button", { name: "Copy" }).click();
    await dialog.getByRole("button", { name: "I saved it" }).click();
    await dialog.getByPlaceholder("xxxxxxxx").fill(kit.slice(-8));
    await dialog.getByRole("button", { name: "Confirm" }).click();
    await dialog.getByRole("button", { name: "Shield position" }).click();
    await expect(dialog.getByRole("button", { name: "Done — positions shielded" })).toBeVisible();
    await dialog.getByRole("button", { name: "Done — positions shielded" }).click();
    await expect(panel.getByTestId("shield-list")).toContainText("Shielded");

    // Recovery console: a wrong kit is rejected before anything is sent.
    await panel.getByRole("link", { name: "Use recovery kit" }).click();
    await expect(page).toHaveURL(/\/quantum\?account=/);
    const consoleCard = page.locator("#recovery");
    const wrongKit = encodeKit(generateSeed());
    await consoleCard.getByPlaceholder("OQS1-…").fill(wrongKit);
    await consoleCard.getByRole("button", { name: "Check kit" }).click();
    await expect(consoleCard.getByText("This recovery kit does not match the shield on this position.")).toBeVisible();

    // The right kit moves the position to a fresh wallet (quantum-signed, wallet only pays gas).
    const fresh = "0x90F79bf6EB2c4f870365E785982E1f101E93b906";
    await consoleCard.getByPlaceholder("OQS1-…").fill(kit);
    await consoleCard.getByRole("button", { name: "Check kit" }).click();
    await expect(consoleCard.getByText(/Kit matches/)).toBeVisible();
    await expect(consoleCard.getByTestId("keys-left")).toHaveText(/64 OF 64 ONE-TIME KEYS LEFT/);
    await consoleCard.getByPlaceholder("0x…").last().fill(fresh);
    const switchButton = consoleCard.getByRole("button", { name: "Switch to Elysium" });
    if (await switchButton.isVisible()) await switchButton.click();
    await consoleCard.getByRole("button", { name: "Sign with kit & submit" }).click();
    await expect(consoleCard.getByText(/Done — confirmed on Elysium/)).toBeVisible();

    // Onchain: the position and its shield now belong to the fresh wallet.
    const pool = process.env.E2E_POOL_ADDRESS as `0x${string}`;
    const read = async (functionName: "contributionOf" | "isShielded", who: string) =>
      rpc("eth_call", [{ to: pool, data: encodeFunctionData({ abi: oasisPoolAbi, functionName, args: [who as `0x${string}`] }) }, "latest"]);
    expect(BigInt((await read("contributionOf", fresh)) as string)).toBe(500000000000000000n);
    expect(BigInt((await read("contributionOf", "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266")) as string)).toBe(0n);
    expect(BigInt((await read("isShielded", fresh)) as string)).toBe(1n);
  });

  test("admin requires an allowlisted, signed-in wallet", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Connect an admin wallet" })).toBeVisible();
    const res = await page.request.get("/api/admin/pools");
    expect(res.status()).toBe(403);
  });

  test("admin sees live contract state and cannot override it editorially", async ({ page }) => {
    await page.goto("/admin");
    await connectMockWallet(page);
    await page.getByRole("button", { name: "Sign in" }).click();
    // Overview reads the pool contract directly.
    const table = page.getByRole("table");
    await expect(table).toContainText("Rolex Daytona Panda");
    await expect(table).toContainText("Live");
    await expect(table).toContainText("0.5 / 100 HYPE");

    // Marking a pool LIVE without a contract is rejected server-side.
    await page.getByRole("tab", { name: "pools" }).click();
    const patek = page.locator("li", { hasText: "Patek Philippe Nautilus 5711" });
    await patek.getByRole("button", { name: "Edit" }).click();
    await page.getByLabel("Editorial status").selectOption("LIVE");
    await page.getByRole("button", { name: "Save pool" }).click();
    await expect(page.getByText("Status LIVE requires an attached pool contract.")).toBeVisible();
  });
});
