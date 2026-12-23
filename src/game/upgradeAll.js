// Hub "Upgrade all": buy the remaining tiers of one item in order, stopping at the
// first one the purse can't cover. `costs` is the price of each remaining tier, next first.
export function planUpgradeAll(costs, souls) {
    let cost = 0, steps = 0;
    for (const c of costs) {
        if (cost + c > souls) break;
        cost += c;
        steps++;
    }
    return { steps, cost, remaining: costs.length, fullCost: costs.reduce((a, b) => a + b, 0) };
}
