"use client";

import { createContext, useContext } from "react";
import type { PublicAgent } from "@/lib/session";

export const AgentContext = createContext<PublicAgent | null>(null);
export const useAgent = () => useContext(AgentContext);
