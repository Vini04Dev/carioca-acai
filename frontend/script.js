// ================================================================
// DADOS DO CARDÁPIO E DESTAQUES
// ================================================================
const destaques = [
    { nome: 'Açai 500ml', descricao: 'Cremoso e refrescante', preco: 'R$ 21,00', img: 'templates/destaque1.png',
        link: 'pedido.html?produto=acai' },
    { nome: 'Sacolé Gourmet', descricao: 'Refrescante', preco: 'R$ 8,00', img: 'templates/destaque2.png',
        link: 'pedido.html?produto=sacole' },
    { nome: 'Chocolate Quente', descricao: 'Cremoso e quentinho', preco: 'R$ 18,00',
        img: 'templates/destaque3.png', link: 'pedido.html?produto=chocolate-quente' }
];

const categorias = [
    { nome: 'Açaí', img: 'templates/acai.png', link: 'pedido.html?produto=acai' },
    { nome: 'Copo de Frutas', img: 'templates/copofrutas.png', link: 'pedido.html?produto=copo-frutas' },
    { nome: 'Sacolé', img: 'templates/sacole.png', link: 'pedido.html?produto=sacole' },
    { nome: 'Bolo de Fatia', img: 'templates/bolo.png', link: 'pedido.html?produto=bolo' },
    { nome: 'Chocolate Quente', img: 'templates/choco.png', link: 'pedido.html?produto=chocolate-quente' },
    { nome: 'Choco + Pão', img: 'templates/chocopao.png', link: 'pedido.html?produto=chocolate-pao' }
];

// ================================================================
// RENDERIZAR DESTAQUES (3 produtos fixos)
// ================================================================
function renderDestaques() {
    const grid = document.getElementById('destaquesGrid');

    grid.innerHTML = destaques.map(item => `
        <div class="destaque-card" onclick="window.location.href='${item.link}'">
            <div class="destaque-img-wrapper">
                <img 
                    src="${item.img}" 
                    alt="${item.nome}" 
                    style="width:100%; height:auto; max-height:160px; object-fit:contain; border-radius:16px; display:block; aspect-ratio:1/1;"
                    onerror="this.parentElement.innerHTML='<div style=\\'height:160px;display:flex;align-items:center;justify-content:center;font-size:2rem;color:var(--gray-300);\\'>Imagem</div>'"
                >
            </div>
            <div class="card-body">
                <h3>${item.nome}</h3>
                <p>${item.descricao}</p>
                <div class="price">${item.preco}</div>
            </div>
        </div>
    `).join('');
}

// ================================================================
// RENDERIZAR CATEGORIAS
// ================================================================
function renderCategories() {
    const grid = document.getElementById('catalogGrid');

    grid.innerHTML = categorias.map(cat => `
        <a href="${cat.link}" class="catalog-card">
            <div class="card-info">
                <h4>${cat.nome}</h4>
                <p>Clique para pedir</p>
            </div>
            <div class="card-img-wrapper">
                <img src="${cat.img}" alt="${cat.nome}" onerror="this.style.display='none'">
            </div>
        </a>
    `).join('');
}

// ================================================================
// TOAST
// ================================================================
function toast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(el._timeout);
    el._timeout = setTimeout(() => el.classList.remove('show'), 2500);
}

// ================================================================
// BADGE DO CARRINHO
// ================================================================
function updateCartBadge() {
    const cart = JSON.parse(localStorage.getItem('carioca_carrinho') || '[]');
    const total = cart.reduce((sum, item) => sum + (item.quantidade || 1), 0);
    document.querySelectorAll('#cartBadgeHeader').forEach(el => {
        el.textContent = total;
        el.style.display = total > 0 ? 'inline' : 'none';
    });
}

// ================================================================
// INICIALIZAÇÃO
// ================================================================
document.addEventListener('DOMContentLoaded', function() {
    renderDestaques();
    renderCategories();
    updateCartBadge();

    window.addEventListener('storage', function(e) {
        if (e.key === 'carioca_carrinho') {
            updateCartBadge();
        }
    });
});