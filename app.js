const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const app = express();

app.set('view engine', 'ejs');
// Gunakan express.urlencoded (sudah include di express terbaru, tidak butuh body-parser terpisah sebenarnya)
app.use(express.urlencoded({ extended: true }));

// Inisialisasi Database
// Gunakan 'database.db' agar data tidak hilang saat restart (opsional)
const db = new sqlite3.Database(':memory:', (err) => {
    if (err) console.error("Gagal konek DB:", err.message);
    else console.log("Terhubung ke SQLite (In-Memory)");
});

db.serialize(() => {
    // 1. Buat Tabel
    db.run("CREATE TABLE IF NOT EXISTS Products (id INTEGER PRIMARY KEY, name TEXT, price REAL)");
    db.run("CREATE TABLE IF NOT EXISTS Stocks (product_id INTEGER, quantity INTEGER, FOREIGN KEY(product_id) REFERENCES Products(id))");
    db.run("CREATE TABLE IF NOT EXISTS Purchases (id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER, qty INTEGER, status TEXT, FOREIGN KEY(product_id) REFERENCES Products(id))");

    // 2. Input 10 Produk Awal (Hanya jika tabel kosong)
    db.get("SELECT COUNT(*) as count FROM Products", (err, row) => {
        if (row.count === 0) {
            const stmt = db.prepare("INSERT INTO Products (name, price) VALUES (?, ?)");
            const products = [
                ['Kopi Hitam', 15000], ['Teh Manis', 5000], ['Roti Bakar', 12000], 
                ['Susu Segar', 10000], ['Pisang Goreng', 8000], ['Mie Instan', 6000],
                ['Nasi Goreng', 20000], ['Ayam Goreng', 18000], ['Es Jeruk', 7000], ['Air Mineral', 4000]
            ];
            products.forEach((p, i) => {
                stmt.run(p[0], p[1], function(err) {
                    // Gunakan this.lastID untuk mendapatkan ID produk yang baru masuk
                    db.run("INSERT INTO Stocks (product_id, quantity) VALUES (?, ?)", [this.lastID, 50]);
                });
            });
            stmt.finalize();
        }
    });
});

// --- ROUTES ---

app.get('/', (req, res) => {
    const query = `
        SELECT p.id, p.name, p.price, s.quantity, 
        (SELECT COUNT(*) FROM Purchases WHERE product_id = p.id AND status = 'COMPLETED') as sold
        FROM Products p JOIN Stocks s ON p.id = s.product_id`;
    
    db.all(query, [], (err, products) => {
        if (err) return res.send(err.message);
        db.all("SELECT pur.*, p.name FROM Purchases pur JOIN Products p ON pur.product_id = p.id", [], (err, purchases) => {
            if (err) return res.send(err.message);
            res.render('admin', { products, purchases });
        });
    });
});

app.post('/buy', (req, res) => {
    const { product_id, qty } = req.body;
    db.run("UPDATE Stocks SET quantity = quantity - ? WHERE product_id = ?", [qty, product_id], (err) => {
        if (err) return res.send(err.message);
        db.run("INSERT INTO Purchases (product_id, qty, status) VALUES (?, ?, 'COMPLETED')", [product_id, qty], () => {
            res.redirect('/');
        });
    });
});

app.post('/cancel', (req, res) => {
    const { purchase_id, product_id, qty } = req.body;
    db.run("UPDATE Stocks SET quantity = quantity + ? WHERE product_id = ?", [qty, product_id], (err) => {
        if (err) return res.send(err.message);
        db.run("UPDATE Purchases SET status = 'CANCELLED' WHERE id = ?", [purchase_id], () => {
            res.redirect('/');
        });
    });
});

// Menghapus data pembelian (Purchase)
app.post('/delete-purchase', (req, res) => {
    const { purchase_id } = req.body;

    db.run("DELETE FROM Purchases WHERE id = ?", [purchase_id], (err) => {
        if (err) {
            console.error(err.message);
            return res.status(500).send("Gagal menghapus data");
        }
        res.redirect('/'); // Kembali ke halaman utama setelah hapus
    });
});

app.listen(3000, () => console.log('Server running on http://localhost:3000'));