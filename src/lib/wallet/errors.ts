import {
  BaseError,
  ContractFunctionRevertedError,
  HttpRequestError,
  InsufficientFundsError,
  TimeoutError,
  UserRejectedRequestError,
} from "viem";

const REVERT_MESSAGES: Record<string, string> = {
  BelowMinimum: "Contribution is below the minimum.",
  CapExceeded: "Pool cap would be exceeded.",
  WalletCapExceeded: "This would exceed the per-wallet limit.",
  PoolFullyFunded: "This pool is already fully committed.",
  PoolNotStarted: "This pool has not opened yet.",
  PoolEnded: "This pool has closed.",
  PoolNotActive: "This pool is no longer accepting contributions.",
  ZeroContribution: "Enter an amount greater than zero.",
  EnforcedPause: "Contributions are temporarily paused.",
  RefundsUnavailable: "Refunds are not available for this pool.",
  NothingToRefund: "There is nothing to refund for this wallet.",
  NativeNotAccepted: "This pool does not accept HYPE.",
  TokenNotAccepted: "This pool only accepts HYPE.",
  PositionShielded: "This position is protected by Quantum Shield. Use your recovery kit on the Quantum Shield page.",
  PositionNotShielded: "This position is not shielded.",
  InvalidQuantumSignature: "This recovery kit does not match the shield on this position.",
  InvalidQuantumKey: "Invalid Quantum Shield key.",
  UnshieldNotRequested: "No unshield request is pending.",
  UnshieldNotReady: "The 7-day unshield delay has not passed yet.",
  MigrationDisabled: "This pool does not allow moving positions.",
  InvalidMigrationTarget: "The destination must be a different, fresh wallet with no position in this pool.",
  NothingToMigrate: "There is no position to move from this wallet.",
};

/** Turns wallet / RPC / contract errors into short, human-readable messages. */
export function humanizeWalletError(error: unknown, fallback = "Transaction failed."): string {
  if (process.env.NODE_ENV !== "production") {
    console.error("[oasis:wallet]", error);
  }
  if (!error) return fallback;

  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) return "Request was rejected in your wallet.";

    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name && REVERT_MESSAGES[name]) return REVERT_MESSAGES[name];
      return "The pool contract rejected this transaction.";
    }

    if (error.walk((e) => e instanceof InsufficientFundsError)) {
      return "Insufficient HYPE to cover the amount plus gas.";
    }
    if (error.walk((e) => e instanceof HttpRequestError || e instanceof TimeoutError)) {
      return "Elysium RPC is temporarily unavailable. Please try again.";
    }
    const name = (error as { name?: string }).name ?? "";
    if (name.includes("ChainMismatch") || name.includes("ChainNotConfigured")) {
      return "Switch to Elysium to continue.";
    }
    if (name === "ConnectorNotConnectedError") return "Connect your wallet to continue.";
  }

  const message = error instanceof Error ? error.message : String(error);
  if (/user rejected|user denied|rejected the request|request rejected/i.test(message)) {
    return "Request was rejected in your wallet.";
  }
  if (/already pending|already processing/i.test(message)) {
    return "Your wallet already has a pending request. Open it to continue.";
  }
  if (/insufficient funds/i.test(message)) return "Insufficient HYPE to cover the amount plus gas.";
  if (/connector not found|provider not found/i.test(message)) {
    return "No compatible wallet found in this browser.";
  }
  return fallback;
}
