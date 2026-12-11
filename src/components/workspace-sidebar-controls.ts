"use client";

import { createContext, type ReactNode } from "react";

export const WorkspaceSidebarControls = createContext<{ expand: ReactNode; actions: ReactNode } | null>(null);
