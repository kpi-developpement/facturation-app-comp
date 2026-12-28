import type { NextConfig } from "next";

const config: NextConfig = {
  // Le mode standalone ne sert qu'à l'image Docker ; « npm start » a besoin du mode normal.
  output: process.env.STANDALONE ? "standalone" : undefined,
  devIndicators: false,
};
export default config;
