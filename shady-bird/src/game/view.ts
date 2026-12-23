import { createBird } from "./bird";
import { createFeathers } from "./feathers";
import type { Quality } from "./contracts";
import { createViewWith, type ViewWithStats } from "./view-core";

export const createView = (canvas: HTMLCanvasElement, q: Quality): ViewWithStats => createViewWith(canvas, q, createBird, createFeathers);
