import { createConfig, http } from "wagmi";
import { base, baseSepolia, mainnet } from "wagmi/chains";
import { coinbaseWallet, injected } from "wagmi/connectors";

export const TARGET_CHAIN_KEY =
  (import.meta.env.VITE_TARGET_CHAIN as "baseSepolia" | "base" | undefined) || "baseSepolia";

export const targetChain = TARGET_CHAIN_KEY === "base" ? base : baseSepolia;

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").trim();

export const ENV_TOKEN_ADDRESS = (import.meta.env.VITE_TOKEN_ADDRESS || "").trim() as
  | `0x${string}`
  | "";

export const EXPLORER_BASE_URL =
  TARGET_CHAIN_KEY === "base" ? "https://basescan.org" : "https://sepolia.basescan.org";

export const wagmiConfig = createConfig({
  chains: [baseSepolia, base, mainnet],
  connectors: [
    injected(),
    coinbaseWallet({
      appName: "RandomFi",
      appLogoUrl: "https://randomfi.io/brand/randomfi-logo-192.png",
      preference: "all",
    }),
  ],
  transports: {
    [baseSepolia.id]: http("https://sepolia.base.org"),
    [base.id]: http("https://mainnet.base.org"),
    [mainnet.id]: http(),
  },
});
