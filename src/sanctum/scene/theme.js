import { float, uniform } from "three/tsl";

export const time = uniform(0);
export const night = uniform(1);
export const day = float(1).sub(night);
