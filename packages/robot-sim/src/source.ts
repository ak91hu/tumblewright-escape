import { asciiMap, PREVIEW } from './course.ts';

export const REFERENCE = `// Right-hand wall follower
while (!atGoal()) {
  const s = sense();
  if (!s.right) { turnRight(); forward(); }
  else if (!s.front) { forward(); }
  else if (!s.left) { turnLeft(); forward(); }
  else { turnLeft(); turnLeft(); }
}
`;

/** Strips the Markdown fence (and any chat text around it) from a pasted AI answer. */
export function stripFence(text: string): { code: string; stripped: boolean; language?: string } {
  const m = text.match(/```([\w+#-]*)[^\n]*\n([\s\S]*?)(?:\n[ \t]*```|$)/);
  if (m) return { code: m[2], stripped: true, language: m[1].toLowerCase() || undefined };
  return { code: text, stripped: false };
}

/** Best-effort detection of a paste in another language; undefined means it looks like JavaScript. */
export function foreignLanguage(code: string, fence?: string): string | undefined {
  if (fence && !['js', 'javascript', 'ts', 'typescript', 'mjs', 'jsx'].includes(fence)) return fence;
  if (/^\s*(def \w+\(.*\)\s*(->.*)?:|while .*:\s*$|if .*:\s*$|elif |from \w+ import |import \w+\s*$)/m.test(code)) return 'python';
  if (/^\s*(#include|using namespace|public (static|class)|fn \w+\()/m.test(code)) return 'another language';
  return undefined;
}

/** A program that never reads a sensor is a fixed sequence of moves. */
export const isFixedSequence = (code: string) =>
  !/\b(sense|scan|position|atGoal)\s*\(/.test(code.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''));

export const API_DOC = `forward()               Moves one cell ahead. Hitting an obstacle or the border stops the run with an error.
turnLeft(), turnRight() Turns 90 degrees on the spot.
sense()                 Returns { front, left, right } as booleans, relative to the robot.
                        true means that the neighbouring cell is blocked or outside the course.
scan()                  Returns a 3 x 3 array, always north-up: grid[0] is the northern row, grid[1][1] is the robot.
                        Values: 'free', 'wall', 'goal', 'out'.
position()              Returns { x, y }; x is 0-9 towards the east, y is 0-6 towards the north.
heading()               Returns 'N', 'E', 'S' or 'W'.
atGoal()                Returns true when the robot stands on the goal cell.
log(msg)                Writes a message to the robot's display.`;

export const aiPrompt = () => `Write a JavaScript program that drives a robot through an obstacle course.

THE COURSE
- A grid of 10 x 7 cells. x grows to the east (0-9), y grows to the north (0-6).
- The robot starts at (0,0), the bottom-left corner, facing north. The goal is (9,6), the top-right corner.
- Some cells are blocked. The robot moves only in the four main directions.
- The program is tested on four HIDDEN courses with different obstacles. A path always exists.
  Do not hard-code a route: use the sensors.

ROBOT API (global, synchronous functions)
${API_DOC}

EXAMPLE COURSE (S = start, G = goal, # = blocked)
${asciiMap(PREVIEW)}

LIMITS
- At most 300 forward steps per course, 2 seconds of CPU time, 10,000 API calls, 20 KB of code.
- No network, no DOM, no timers, no imports, no async code.
- Bonus: reach the goal within 1.5 times the length of the shortest path.

OUTPUT FORMAT
Answer with a single JavaScript code block only. The code runs top to bottom as a script, so if you define a
function, also call it.`;
