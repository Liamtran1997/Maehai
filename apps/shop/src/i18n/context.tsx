"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { Lang } from "./index";

const Ctx = createContext<Lang>("th");

export const LangProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
export const useLang = () => useContext(Ctx);
