from flask import Flask, render_template, request, redirect, url_for, flash
from models import db, Product, Order, OrderItem

app = Flask(__name__)
app.config['SECRET_KEY'] = 'change-moi-en-prod'
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///boutique.db'
db.init_app(app)

@app.route('/')
def index():
    total_products = Product.query.count()
    total_orders = Order.query.count()
    total_revenue = db.session.query(db.func.sum(Order.total)).scalar() or 0
    return render_template('index.html',
                           total_products=total_products,
                           total_orders=total_orders,
                           total_revenue=round(total_revenue, 2))

# --- Gestion des produits ---
@app.route('/products')
def products():
    all_products = Product.query.all()
    return render_template('products.html', products=all_products)

@app.route('/product/add', methods=['GET', 'POST'])
def add_product():
    if request.method == 'POST':
        name = request.form['name']
        category = request.form['category']
        price = float(request.form['price'])
        stock = int(request.form['stock'])
        product = Product(name=name, category=category, price=price, stock=stock)
        db.session.add(product)
        db.session.commit()
        flash('Produit ajouté !', 'success')
        return redirect(url_for('products'))
    return render_template('product_form.html', product=None)

@app.route('/product/edit/<int:id>', methods=['GET', 'POST'])
def edit_product(id):
    product = Product.query.get_or_404(id)
    if request.method == 'POST':
        product.name = request.form['name']
        product.category = request.form['category']
        product.price = float(request.form['price'])
        product.stock = int(request.form['stock'])
        db.session.commit()
        flash('Produit modifié !', 'success')
        return redirect(url_for('products'))
    return render_template('product_form.html', product=product)

@app.route('/product/delete/<int:id>')
def delete_product(id):
    product = Product.query.get_or_404(id)
    db.session.delete(product)
    db.session.commit()
    flash('Produit supprimé.', 'info')
    return redirect(url_for('products'))

# --- Gestion des commandes ---
@app.route('/orders')
def orders():
    all_orders = Order.query.order_by(Order.date.desc()).all()
    return render_template('orders.html', orders=all_orders)

@app.route('/order/new', methods=['GET', 'POST'])
def new_order():
    products = Product.query.filter(Product.stock > 0).all()
    if request.method == 'POST':
        product_ids = request.form.getlist('product_id')
        quantities = request.form.getlist('quantity')

        order = Order(total=0)
        db.session.add(order)
        total = 0.0

        for pid, qty in zip(product_ids, quantities):
            qty = int(qty)
            if qty <= 0:
                continue
            product = Product.query.get(int(pid))
            if product and product.stock >= qty:
                item = OrderItem(order=order, product=product, quantity=qty)
                product.stock -= qty
                total += product.price * qty
                db.session.add(item)
            else:
                flash(f'Stock insuffisant pour {product.name}', 'danger')

        order.total = total
        db.session.commit()
        flash('Commande créée.', 'success')
        return redirect(url_for('orders'))

    return render_template('order_form.html', products=products)

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
    app.run(debug=True)
