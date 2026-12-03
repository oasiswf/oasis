/** Shared editorial copy. Kept in one place so pages never drift apart. */

export const TAGLINE = "Rare assets. Clear pools. Onchain ownership.";

export const WHY_OASIS = [
  {
    title: "Curated rare assets",
    body: "Every pool starts with a selected collectible-grade physical asset — not an endless listing.",
    icon: "diamond",
  },
  {
    title: "Fractional onchain access",
    body: "Participate in a pool without purchasing the entire asset yourself.",
    icon: "layers",
  },
  {
    title: "Transparent pool tracking",
    body: "Funding, contributions and position activity are visible through wallet-native, onchain records.",
    icon: "activity",
  },
] as const;

export const HOW_STEPS = [
  {
    n: "01",
    title: "Asset sourced",
    body: "A rare, collectible-grade asset is identified and acquired or prepared for a pool.",
  },
  {
    n: "02",
    title: "Authentication & pool setup",
    body: "Condition, provenance, authentication and pool terms are prepared and documented.",
  },
  {
    n: "03",
    title: "Users participate",
    body: "Connect an Elysium-compatible wallet and contribute HYPE to an open pool contract.",
  },
  {
    n: "04",
    title: "Ownership tracked",
    body: "Your contribution and proportional pool position are recorded onchain and visible in your portfolio.",
  },
] as const;

export const LIFECYCLE = [
  { key: "sourced", title: "Sourced", body: "A rare asset is identified and secured for the pool." },
  { key: "verified", title: "Verified", body: "Authentication and condition are documented." },
  { key: "pooled", title: "Pooled", body: "The pool contract opens on Elysium for contributions." },
  { key: "funded", title: "Funded", body: "The target is reached and the pool is finalized onchain." },
  { key: "stored", title: "Stored", body: "The asset is held in documented custody." },
  { key: "exit", title: "Exit / resale", body: "A possible future sale — timing and price are never guaranteed." },
] as const;

export const ELYSIUM_FEATURES = [
  { title: "Pool contributions", body: "Contribute using supported Elysium assets, starting with native HYPE.", icon: "bolt" },
  { title: "Ownership tracking", body: "Track your proportional pool position from your wallet.", icon: "layers" },
  { title: "Onchain activity", body: "Contribution and settlement events remain inspectable on Elysium.", icon: "activity" },
  { title: "Wallet-native access", body: "Connect an EVM wallet — no separate Oasis account.", icon: "wallet" },
] as const;

export const RISKS = [
  {
    title: "Asset value risk",
    body: "The market value of watches, sneakers, bags and collectibles moves with demand, condition and taste. Asset values can decrease.",
  },
  {
    title: "Liquidity risk",
    body: "Pool positions may not be transferable or saleable when you want. Liquidity is not guaranteed.",
  },
  {
    title: "Exit timing risk",
    body: "Any resale depends on market conditions and pool terms. Exit timing is not guaranteed, and an exit may never occur.",
  },
  {
    title: "Custody risk",
    body: "Physical assets can be lost, damaged or mishandled. Custody arrangements are published per pool and should be reviewed.",
  },
  {
    title: "Authentication risk",
    body: "Authentication reduces but cannot eliminate the risk of counterfeit, altered or misdescribed items.",
  },
  {
    title: "Smart-contract risk",
    body: "Pool contracts are tested but may contain undiscovered bugs. Onchain transactions are generally irreversible.",
  },
  {
    title: "Cryptographic & quantum risk",
    body: "Wallets sign with elliptic-curve keys that a sufficiently large quantum computer could break in future. No such computer is publicly known today. Oasis offers an optional Quantum Shield for pool positions; it does not protect other assets in your wallet or the network itself.",
  },
  {
    title: "Blockchain risk",
    body: "Elysium, its RPC providers, bridges or wallets may experience outages, congestion or failures outside Oasis' control.",
  },
  {
    title: "Regulatory risk",
    body: "The treatment of fractional interests in real-world assets differs between jurisdictions and may change.",
  },
  {
    title: "Counterparty risk",
    body: "Sellers, authenticators, custodians, logistics providers and the pool operator are counterparties whose performance is required.",
  },
] as const;
