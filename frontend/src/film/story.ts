/** What the page tells the film. Shares are units held over the target, 0 to 1, for O−, O+, A−, A+, B−, B+, AB−, AB+. */
export interface Story { group: number; shares: number[]; over: number; lit: boolean[]; touched: boolean; crossing: boolean }
export const story: Story = { group: 1, shares: [0.3, 0.7, 0.3, 0.7, 0.3, 0.7, 0.3, 0.6], over: -1, lit: new Array<boolean>(8).fill(true), touched: false, crossing: true };
