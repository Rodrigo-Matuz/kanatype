import { domMax } from "motion/react";

/**
 * The Motion feature set the app loads after its first render: animation, gestures, drag and layout
 * animation. It lives in its own file so `LazyMotion` can fetch it with a dynamic import instead of
 * putting it in the first bundle.
 */
export default domMax;
