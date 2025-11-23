# Nat Shop Inventory

A simple, offline-first inventory web app to check product availability, set prices, and track quantities. Data is stored in your browser (localStorage), no backend required.

## Features
- Add and update products: name, price, quantity
- Availability badges: In stock, Low (≤5), Out of stock
- Live search and "In stock only" filter
- Totals summary: number of products, total items, total stock value
- Edit and delete actions per product
- Import/Export JSON backup
- Mobile-friendly UI

## How to Run
1. Open the folder `nat shop`.
2. Double-click `index.html` to open it in your browser.

No installation needed. Your data is saved automatically in your browser on this device.

## Tips
- Use the search bar to quickly find items.
- Check "In stock only" to hide out-of-stock products.
- Click Export regularly to keep a backup. You can Import it later on the same or another device.
- Currency formatting follows your system locale.

## File Structure
- `index.html` — App layout and elements
- `style.css` — Styling
- `script.js` — App logic and storage

## Privacy
All data stays on your device. There is no server.
