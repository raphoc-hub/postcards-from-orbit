// The words about a plot's trees: one sentence, written here and nowhere else, so the printed
// card, the owner's page, the desk and the visit all say the same thing. Shared by the server and
// the pages (no imports, no I/O). The figures come from src/orbit/trees.js; nothing is counted here.
const n0 = (n) => Math.round(Number(n) || 0).toLocaleString("en-GB");

// Why the rule kept no spot, in plain words, by the reason it gave most often.
const WHY = {
  narrow: (t) => `less than ${t.rules?.stripM ?? 9} m of open ground lies between its fences and its buildings`,
  street: () => "its open ground is on the street side, where a line could block a gate",
  building: () => "the free ground along its fences is too close to the buildings",
  roof: () => "the free ground along its fences is too close to the roof that would carry the panels",
  tree: () => "the free stretches of its fences are planted already",
  green: () => "the free stretches of its fences are planted already",
  busy: () => "the photo shows the ground along its fences in use",
};
export function whyNoLine(trees) {
  const counts = Object.entries(trees?.why || {}).filter(([k]) => WHY[k]).sort((a, b) => b[1] - a[1]);
  if (!counts.length) return "no free strip was found along its fences";
  const [first, second] = counts;
  let text = WHY[first[0]](trees);
  if (second && WHY[second[0]](trees) !== text && second[1] * 5 >= (trees.tried || 0)) text += `, and elsewhere ${WHY[second[0]](trees)}`;
  return text;
}

export const linesInWords = (trees) => {
  const lines = trees?.lines || [];
  const sides = [...new Set(lines.map((l) => l.side))];
  const where = sides.length === 1 ? `its ${sides[0]} fence` : sides.length === 2 ? `its ${sides[0]} and ${sides[1]} fences` : "its fences";
  return { where, count: lines.reduce((s, l) => s + l.trees, 0), metres: lines.reduce((s, l) => s + l.lengthM, 0) };
};

// "Trees: 14 stand on this plot today. A line of 16 new ones fits along its south fence ..."
export function treeSentence(trees) {
  if (!trees || !trees.plot) return "";
  // Crowns that touch are hard to tell apart from above, so a large count is given as "about".
  const standing = trees.standing === 0 ? "No tree stands on this plot today." : `${trees.standing > 5 ? "About " : ""}${n0(trees.standing)} ${trees.standing === 1 ? "tree stands" : "trees stand"} on this plot today.`;
  const { where, count, metres } = linesInWords(trees);
  if (count > 0) return `Trees: ${standing} ${n0(count)} new ones fit in ${trees.lines.length === 1 ? "a line" : `${trees.lines.length} lines`} along ${where} (${n0(metres)} m, one every ${trees.rules?.spacingM ?? 8} m), on open ground beside a neighbour, where no gate can be: a sketch by rule, to be checked on site.`;
  return `Trees: ${standing} No new line is proposed: ${whyNoLine(trees)}.`;
}

// The short form, for a caption or a list.
export function treeShort(trees) {
  if (!trees || !trees.plot) return "";
  const { count } = linesInWords(trees);
  return count > 0 ? `${n0(count)} new trees along the fence, ${trees.standing > 5 ? "about " : ""}${n0(trees.standing)} standing today` : `${trees.standing > 5 ? "about " : ""}${n0(trees.standing)} ${trees.standing === 1 ? "tree" : "trees"} on the plot today, no room for a new line`;
}
