# Shopify Product Bundle Discount Function

This repository contains a powerful, customizable Shopify Function designed to offer "product bundle" discounts. It is managed entirely through Shopify Admin metafields, allowing non-technical users to create and manage complex promotional offers without needing to edit code.

## Features

- **Multiple Discount Types**: Supports three types of discounts for bundles:
  - `flat_price`: Sets a fixed total price for the bundle (e.g., "Buy 3 for ₹3000").
  - `fixed_amount`: Applies a fixed monetary discount to the bundle (e.g., "Get ₹1000 off when you buy 3").
  - `percentage`: Applies a percentage discount to the bundle (e.g., "Get 20% off when you buy 4").

- **"Best Deal" Logic**: Automatically calculates all possible bundle combinations in the cart and applies the one that gives the customer the largest total discount.

- **Dynamic Configuration**: All bundle rules are pulled from a Shop metafield, allowing admins to add, remove, or modify offers directly from the Shopify Admin.

- **Performance Optimized**: Uses a high-performance Dynamic Programming approach to safely handle large carts without hitting Shopify's execution limits.

- **Unit-Level Tracking**: Correctly handles scenarios where a single product with a high quantity can be split across multiple different bundles.

## Prerequisites

Before you begin, ensure you have the following:

- A Shopify Partner account.
- The Shopify CLI installed and authenticated on your local machine.
- An existing Shopify App project where this function will live.
- The target Shopify store where you want to install the app must be on a Shopify Plus plan to use custom functions.

## Installation on a New Store

Follow these steps to install and configure the function on a different Shopify store.

### Step 1: Connect Your App to the New Store

In your terminal, navigate to your Shopify app's root directory and run the dev command, pointing it to the new store's URL.

```bash
shopify app dev --store [new-store-name.myshopify.com]
```

(Replace `[new-store-name.myshopify.com]` with the new store's URL)

The CLI will guide you through the process of installing the app on this new store.

### Step 2: Deploy the Function

Once the app is installed, deploy your function extension to the new store.

```bash
shopify app deploy
```

This command pushes your function's code and its GraphQL query to Shopify's servers. After a successful deployment, the CLI will output the details of your function, including a crucial `functionId`. Copy this ID for the next step.

### Step 3: Create the Automatic Discount

The function is deployed, but Shopify doesn't know to use it yet. You must create an automatic discount that is linked to your function.

1. Install a GraphQL client app on your store, such as the official Shopify GraphiQL app.
2. Open the GraphiQL app and run the following mutation.

**Important**: Replace the `functionId` with the ID you copied from the deploy command output. Give the discount a unique title.

```graphql
mutation {
  discountAutomaticAppCreate(
    automaticAppDiscount: {
      title: "Product Bundle Offer" # Can be anything you want
      functionId: "YOUR_FUNCTION_ID_HERE" # Paste the ID from the deploy command
      startsAt: "2025-08-01T00:00:00Z" # Set to a current or past date to activate
      discountClasses: [PRODUCT]
    }
  ) {
    automaticAppDiscount {
      discountId
    }
    userErrors {
      field
      message
    }
  }
}
```

### Step 4: Create Metafield Definitions

The function relies on two Shop-level metafields to work. You must create these on the new store.

1. In the new store's Shopify Admin, go to **Settings > Custom data**.
2. Select **Shop** and click **Add definition**.

**Create the "Enable Switch" Metafield:**
- **Name**: Enable Bundle Offer
- **Namespace and key**: `custom.enable_bundle_offer`
- **Type**: True or false (Select this from the list)
- Click **Save**.

**Create the "Bundle Rules" Metafield:**
- Click **Add definition** again.
- **Name**: Bundle Rules
- **Namespace and key**: `custom.bundle`
- **Type**: JSON (Select this from the list)
- Click **Save**.

### Step 5: Populate Metafield Values

Now, you need to add your actual bundle rules to the new store.

1. In the **Settings > Custom data > Shop** section, you will see your newly created metafields listed.
2. Click on **Enable Bundle Offer** and set it to `true`.
3. Click on **Bundle Rules** and paste your JSON configuration into the text area. See the "Metafield Configuration" section below for examples.
4. Save your changes.

### Step 6: Verify the Discount

Finally, verify that the discount is active in your store's admin.

1. In the new store's Shopify Admin, go to **Discounts**.
2. You should see the new discount you created via the mutation (e.g., "Product Bundle Offer"). It should be active.

Your bundle discount function is now fully installed, configured, and live on the new store.

## Metafield Configuration

The `custom.bundle` metafield must be a valid JSON object with a single key, `bundles`, which is an array of rule objects.

### JSON Structure:

```json
{
  "bundles": [
    {
      "discountType": "flat_price",
      "name": "Buy 3 Bundle",
      "collectionId": "gid://shopify/Collection/310063661174",
      "quantity": 3,
      "flatPrice": 3000,
      "message": "3-Item Bundle Deal!",
      "active" : true
    },
    {
      "discountType": "percentage",
      "name": "Buy 4 Bundle",
      "collectionId": "gid://shopify/Collection/310063759478",
      "quantity": 4,
      "percentage": 20,
      "message": "20% Off 4-Item Bundle",
      "active" : false
    },
    {
      "discountType": "fixed_amount",
      "name": "Buy 2 T-Shirts",
      "collectionId": "gid://shopify/Collection/ANOTHER_ID",
      "quantity": 2,
      "fixedAmount": 1000,
      "message": "₹1000 Off 2 T-Shirts",
      "active" : true
    }
  ]
}
```

### Key Fields:

- **discountType**: Must be one of `flat_price`, `percentage`, or `fixed_amount`.
- **name**: An internal name for the rule (used for creating dynamic messages).
- **collectionId**: The GID of the collection containing the eligible products.
- **quantity**: The number of items required to form the bundle.
- **flatPrice / percentage / fixedAmount**: The value for the discount. Only include the one that matches the discountType.
- **message**: The message that will appear on the discounted line items at checkout.
- - **active**: A flag to enable or disable the bundle rule functionality. If false, no  processing should occur for this specific rule.
