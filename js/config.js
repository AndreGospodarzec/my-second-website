// Everything you'd want to change lives here.
export const store = {
  brand: 'Moya', brandJa: '靄',
  price: 39.99,              // price in USD
  currency: 'USD',
  open: false,               // set to true once checkout, shipping and returns are real

  // Connect Shopify: fill these in and the Checkout and Buy now buttons go to real Shopify checkout.
  shopifyDomain: '',         // e.g. 'your-store.myshopify.com'
  variants: { gray: '', navy: '', shadow: '' },   // Shopify variant ID for each colour

  // Leave as null until you have the real answer. The site says "to be confirmed" until then.
  shipping: 'Delivered in 2 to 3 weeks, within the US.',   // add tracking once the supplier confirms it
  returns: 'Full refund if your hat doesn’t arrive within 3 weeks, or if it arrives damaged or wrong.',
  care: null,                // full wash and dry instructions from the supplier
  madeIn: null,              // e.g. 'Japan', only after the supplier confirms it in writing
};
export const colours = {
  gray:   { name: 'Light gray',  swatch: '#c9c6c3', linear: [0.66, 0.64, 0.63] },
  navy:   { name: 'Navy',        swatch: '#2f3658', linear: [0.017, 0.021, 0.062] },
  shadow: { name: 'Shadow blue', swatch: '#44656f', linear: [0.056, 0.122, 0.148] },
};
