/**
 * @typedef {import("../generated/api").RunInput} RunInput
 * @typedef {import("../generated/api").FunctionRunResult} FunctionRunResult
 */

import { ProductDiscountSelectionStrategy } from "../generated/api";
/**
 * @param {RunInput} input
 * @returns {FunctionRunResult}
 */
export function cartLinesDiscountsGenerateRun(input) {
  const isBundleEnabled = input.shop?.enableBundleOffer?.jsonValue;
  if (isBundleEnabled === "false" || isBundleEnabled === false) {
    console.log("Bundle offers are disabled");
    return { operations: [] };
  }
  
  // const bundleRules = input.shop?.bundle?.jsonValue?.bundles || [];
  const bundleRules = [...(input.shop?.bundle?.jsonValue?.bundles || [])]
  .sort((a, b) => (Number(b?.quantity) || 0) - (Number(a?.quantity) || 0));

  if (bundleRules.length === 0) {
    console.log("No bundle rules found in metafields");
    return { operations: [] };
  }
  
  const allOperations = [];
  let remainingLines = [...input.cart.lines];

  for (const rule of bundleRules) {
    const isRuleActive = rule.active === "true" || rule.active === true;
    if (!isRuleActive) {
      console.log(`Skipping inactive rule: ${rule.name || 'unnamed'}`);
      continue;
    }

    const { eligibleLines } = findEligibleLines(remainingLines, rule.collectionId);

    if (!eligibleLines.length) {
      continue;
    }

    const totalEligibleQuantity = eligibleLines.reduce((sum, line) => sum + line.quantity, 0);

    if (totalEligibleQuantity < rule.quantity) {
      continue;
    }

    const bundlesCount = Math.floor(totalEligibleQuantity / rule.quantity);
    if (bundlesCount === 0) {
      continue;
    }

    const { lineDiscounts, bundledLineIds } = calculateBestDiscount(eligibleLines, rule, bundlesCount);

    if (lineDiscounts.length > 0) {
      allOperations.push(...lineDiscounts);
      remainingLines = remainingLines.filter(line => !bundledLineIds.has(line.id));
    }
  }

  if (allOperations.length === 0) {
    console.log("No applicable bundles found across all rules.");
    return { operations: [] };
  }

  const finalOperation = {
    productDiscountsAdd: {
      candidates: allOperations,
      selectionStrategy: ProductDiscountSelectionStrategy.All,
    }
  };

  console.log("Returning final discount object:", JSON.stringify({ operations: [finalOperation] }, null, 2));
  return { operations: [finalOperation] };
}


function findEligibleLines(lines, collectionId) {
  const eligibleLines = [];

  for (const line of lines) {
    const isMember = line.merchandise.product?.inCollections.some(c => c.collectionId === collectionId && c.isMember);
    const hasPrice = parseFloat(line.cost.totalAmount.amount) > 0;

    if (isMember && hasPrice) {
      eligibleLines.push(line);
    }
  }
  return { eligibleLines };
}


function calculateBestDiscount(eligibleLines, rule, bundlesCount) {
  const bundledItemCount = bundlesCount * rule.quantity;

  const individualItems = eligibleLines.flatMap(line => {
    const pricePerItem = parseFloat(line.cost.totalAmount.amount) / line.quantity;
    return Array(line.quantity).fill({ lineId: line.id, price: pricePerItem });
  });

  individualItems.sort((a, b) => b.price - a.price);

  const itemsToDiscount = individualItems.slice(0, bundledItemCount);
  const bundledLineIds = new Set(itemsToDiscount.map(item => item.lineId));

  const originalBundledItemsPrice = itemsToDiscount.reduce((sum, item) => sum + item.price, 0);
  
  let totalDiscountAmount = 0;
  
  switch (rule.discountType) {
    case "flat_price":
      const targetBundlePrice = bundlesCount * rule.flatPrice;
      totalDiscountAmount = originalBundledItemsPrice - targetBundlePrice;
      break;
      
    case "fixed_amount":
      totalDiscountAmount = bundlesCount * rule.fixedAmount;
      break;
      
    case "percentage":
      const percentageDecimal = rule.percentage / 100;
      totalDiscountAmount = originalBundledItemsPrice * percentageDecimal;
      break;
      
    default:
      console.log(`Unknown discount type: ${rule.discountType}`);
      return { lineDiscounts: [], bundledLineIds: new Set() };
  }

  if (totalDiscountAmount <= 0) {
    return { lineDiscounts: [], bundledLineIds: new Set() };
  }

  const discountsByLine = itemsToDiscount.reduce((acc, item) => {
    acc[item.lineId] = (acc[item.lineId] || 0) + item.price;
    return acc;
  }, {});

  const lineDiscounts = Object.entries(discountsByLine).map(([lineId, originalPriceInLine]) => {
    if (originalBundledItemsPrice <= 0) {
      console.log("Warning: originalBundledItemsPrice is zero or negative, skipping discount calculation");
      return null;
    }
    const proportion = originalPriceInLine / originalBundledItemsPrice;
    const discountForLine = totalDiscountAmount * proportion;
    return {
      message: rule.message,
      targets: [{ cartLine: { id: lineId } }],
      value: {
        fixedAmount: {
          amount: discountForLine.toFixed(2),
          appliesToEachItem: false
        }
      }
    };
  }).filter(discount => discount !== null);

  const actuallyDiscountedLineIds = new Set(lineDiscounts.map(discount => discount.targets[0].cartLine.id));

  return { lineDiscounts, bundledLineIds: actuallyDiscountedLineIds };
}
