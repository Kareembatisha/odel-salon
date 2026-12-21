/** A page language set by one test must not reach the next: translated numbers follow it. */
import { beforeEach } from "vitest";

beforeEach(() => document.documentElement.removeAttribute("lang"));
