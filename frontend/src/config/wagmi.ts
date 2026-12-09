import { createConfig, http } from "wagmi";
import { base, baseSepolia } from "wagmi/chains";
import { injected } from "wagmi/connectors";

export const TARGET_CHAIN_KEY =
  (import.meta.env.VITE_TARGET_CHAIN as "baseSepolia" | "base" | undefined) || "baseSepolia";

export const targetChain = TARGET_CHAIN_KEY === "base" ? base : baseSepolia;

export const CONTRACT_ADDRESS = (import.meta.env.VITE_CONTRACT_ADDRESS || "").trim() as
  | `0x${string}`
  | "";

export const IS_LIVE_CONTRACT = /^0x[a-fA-F0-9]{40}$/.test(CONTRACT_ADDRESS);

export const EXPLORER_BASE_URL =
  TARGET_CHAIN_KEY === "base" ? "https://basescan.org" : "https://sepolia.basescan.org";

export const wagmiConfig = createConfig({
  chains: [baseSepolia, base],
  connectors: [injected()],
  transports: {
    [baseSepolia.id]: http("https://sepolia.base.org"),
    [base.id]: http("https://mainnet.base.org"),
  },
});
