const { parseHtmlToFigmaTree } = require('./dist/mcp-server/tools/uiDesign/parser/htmlTailwindParser');

const html = `<section name="Featured Categories" class="w-[1440px] px-16 py-24 flex flex-col gap-12 bg-[#0F172A]">
  <div name="Header Wrapper" class="flex flex-row items-end justify-between w-full">
    <div name="Title Group" class="flex flex-col gap-3">
      <span name="Subtitle" class="text-[#6366F1] font-semibold text-[14px] uppercase tracking-wider">Categories</span>
      <h2 name="Title" class="text-[#FFFFFF] text-[36px] font-bold">Shop by Category</h2>
    </div>
    <div name="Actions" class="flex flex-row items-center gap-2 cursor-pointer">
      <span name="View All" class="text-[#F8FAFC] font-medium text-[16px]">View All</span>
    </div>
  </div>
  <div name="Categories Grid" class="flex flex-row justify-between w-full gap-6">
    <div name="Card1" class="flex flex-col gap-6 items-center flex-1 bg-[#1E293B] border border-[#334155] rounded-2xl p-8">
      <div name="Icon" class="w-16 h-16 rounded-full bg-[#0F172A] flex items-center justify-center border border-[#334155]"></div>
      <div name="Text Info" class="flex flex-col items-center gap-1">
        <h3 name="Name" class="text-[#F8FAFC] font-semibold text-[18px]">Electronics</h3>
        <span name="Count" class="text-[#94A3B8] text-[14px]">2.4k+ Products</span>
      </div>
    </div>
    <div name="Card2" class="flex flex-col gap-6 items-center flex-1 bg-[#1E293B] border border-[#334155] rounded-2xl p-8">
      <div name="Icon" class="w-16 h-16 rounded-full bg-[#0F172A] flex items-center justify-center border border-[#334155]"></div>
      <div name="Text Info" class="flex flex-col items-center gap-1">
        <h3 name="Name" class="text-[#F8FAFC] font-semibold text-[18px]">Fashion</h3>
        <span name="Count" class="text-[#94A3B8] text-[14px]">800+ Products</span>
      </div>
    </div>
    <div name="Card3" class="flex flex-col gap-6 items-center flex-1 bg-[#1E293B] border border-[#334155] rounded-2xl p-8">
      <div name="Icon" class="w-16 h-16 rounded-full bg-[#0F172A] flex items-center justify-center border border-[#334155]"></div>
      <div name="Text Info" class="flex flex-col items-center gap-1">
        <h3 name="Name" class="text-[#F8FAFC] font-semibold text-[18px]">Home</h3>
        <span name="Count" class="text-[#94A3B8] text-[14px]">1.2k+ Products</span>
      </div>
    </div>
    <div name="Card4" class="flex flex-col gap-6 items-center flex-1 bg-[#1E293B] border border-[#334155] rounded-2xl p-8">
      <div name="Icon" class="w-16 h-16 rounded-full bg-[#0F172A] flex items-center justify-center border border-[#334155]"></div>
      <div name="Text Info" class="flex flex-col items-center gap-1">
        <h3 name="Name" class="text-[#F8FAFC] font-semibold text-[18px]">Sports</h3>
        <span name="Count" class="text-[#94A3B8] text-[14px]">500+ Products</span>
      </div>
    </div>
  </div>
</section>`;

const tree = parseHtmlToFigmaTree(html);

function findNode(node, name) {
  if (node.name === name) return node;
  if (node.children) {
    for (const c of node.children) {
      const found = findNode(c, name);
      if (found) return found;
    }
  }
  return null;
}

const grid = findNode(tree, "Categories Grid");
if (grid) {
  console.log("=== Categories Grid ===");
  console.log("  primaryAxisAlignItems:", grid.properties.primaryAxisAlignItems);
  console.log("  itemSpacing:", grid.properties.itemSpacing);
  console.log("  layoutMode:", grid.properties.layoutMode);
  console.log("  children count:", grid.children.length);
  for (let i = 0; i < grid.children.length; i++) {
    const c = grid.children[i];
    console.log("  child[" + i + "] " + c.name + ": layoutGrow=" + c.properties.layoutGrow + ", hSizing=" + c.properties.layoutSizingHorizontal + ", vSizing=" + c.properties.layoutSizingVertical + ", layoutAlign=" + c.properties.layoutAlign);
  }
}

const card = findNode(tree, "Card1");
if (card) {
  console.log("\n=== Card1 ===");
  console.log("  layoutMode:", card.properties.layoutMode);
  console.log("  itemSpacing:", card.properties.itemSpacing);
  console.log("  primaryAxisAlign:", card.properties.primaryAxisAlignItems);
  console.log("  counterAxisAlign:", card.properties.counterAxisAlignItems);
  for (let i = 0; i < card.children.length; i++) {
    const c = card.children[i];
    console.log("  child[" + i + "] " + c.name + ": type=" + c.type + ", hSizing=" + c.properties.layoutSizingHorizontal + ", vSizing=" + c.properties.layoutSizingVertical + ", layoutAlign=" + c.properties.layoutAlign);
  }
}

console.log("\n=== Section ===");
console.log("  primaryAxisAlignItems:", tree.properties.primaryAxisAlignItems);
console.log("  itemSpacing:", tree.properties.itemSpacing);
console.log("  layoutMode:", tree.properties.layoutMode);
