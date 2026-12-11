const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fmt = n => 'R$' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
const STATUS_PEDIDO_ENCERRADO = new Set(['ENTREGUE', 'NEGADO', 'RETIRADO']);
const dep = document.body.dataset.area === 'deposito';
const parsePrice = value => {
    const text = String(value ?? '').trim().replace(/\s/g, '');
    const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
    return Number(normalized);
};

const API_URL = window.DISKOBRA_API_URL || `http://${location.hostname || 'localhost'}:3000`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const diasSemanaFuncionamento = [
    ['seg', 'Seg'], ['ter', 'Ter'], ['qua', 'Qua'], ['qui', 'Qui'],
    ['sex', 'Sex'], ['sab', 'Sáb'], ['dom', 'Dom']
];
const resumoFuncionamento = loja => {
    const diasAbertos = Array.isArray(loja?.diasFuncionamento) ? loja.diasFuncionamento : [];
    if (!diasAbertos.length) return 'Horário não informado';
    const dias = diasSemanaFuncionamento.filter(([valor]) => diasAbertos.includes(valor)).map(([, nome]) => nome);
    const abre = loja.hrAbertura || '';
    const fecha = loja.hrFechamento || '';
    return `${dias.join(', ')} · ${abre && fecha ? `${abre} às ${fecha}` : 'horário não informado'}`;
};

const toastRegion = document.createElement('div');
toastRegion.id = 'siteToastRegion';
toastRegion.className = 'site-toast-region';
toastRegion.hidden = true;
document.body.append(toastRegion);
let toastTimeout = null;
let toastCloseTimeout = null;

const mostrarAviso = (mensagem, tipo = 'info') => {
    const configuracao = {
        success: { titulo: 'Tudo certo!', icone: '✓' },
        error: { titulo: 'Não foi possível concluir', icone: '!' },
        warning: { titulo: 'Atenção', icone: '!' },
        info: { titulo: 'Aviso', icone: 'i' },
    }[tipo] || { titulo: 'Aviso', icone: 'i' };

    window.clearTimeout(toastTimeout);
    window.clearTimeout(toastCloseTimeout);
    toastRegion.innerHTML = `<div class="site-toast site-toast-${tipo}" role="${tipo === 'error' ? 'alert' : 'status'}">
        <span class="site-toast-icon" aria-hidden="true">${configuracao.icone}</span>
        <div class="site-toast-content"><b>${configuracao.titulo}</b><p>${escapeHtml(mensagem)}</p></div>
        <button type="button" class="site-toast-close" data-toast-close aria-label="Fechar aviso">×</button>
    </div>`;
    toastRegion.hidden = false;
    requestAnimationFrame(() => toastRegion.classList.add('visible'));
    toastTimeout = window.setTimeout(fecharAviso, 5200);
};

const fecharAviso = () => {
    window.clearTimeout(toastCloseTimeout);
    toastRegion.classList.remove('visible');
    toastCloseTimeout = window.setTimeout(() => { toastRegion.hidden = true; }, 220);
};

const avisarNaProximaPagina = (mensagem, tipo = 'info') => {
    try {
        sessionStorage.setItem('diskobraAvisoPendente', JSON.stringify({ mensagem, tipo }));
    } catch {
        mostrarAviso(mensagem, tipo);
    }
};

const confirmarAcao = (mensagem, textoConfirmacao = 'Confirmar') => new Promise(resolve => {
    const dialogo = document.createElement('div');
    dialogo.className = 'site-dialog-backdrop';
    dialogo.innerHTML = `<section class="site-dialog" role="alertdialog" aria-modal="true" aria-labelledby="siteDialogTitle" aria-describedby="siteDialogMessage">
        <span class="site-dialog-icon" aria-hidden="true">!</span>
        <h2 id="siteDialogTitle">Confirmar ação</h2>
        <p id="siteDialogMessage">${escapeHtml(mensagem)}</p>
        <div class="site-dialog-actions">
            <button type="button" class="site-dialog-cancel" data-dialog-cancel>Cancelar</button>
            <button type="button" class="site-dialog-confirm" data-dialog-confirm>${escapeHtml(textoConfirmacao)}</button>
        </div>
    </section>`;
    document.body.append(dialogo);

    const finalizar = confirmado => {
        document.removeEventListener('keydown', aoPressionarTecla);
        dialogo.remove();
        resolve(confirmado);
    };
    const aoPressionarTecla = event => {
        if (event.key === 'Escape') finalizar(false);
    };
    dialogo.addEventListener('click', event => {
        if (event.target === dialogo || event.target.closest('[data-dialog-cancel]')) finalizar(false);
        if (event.target.closest('[data-dialog-confirm]')) finalizar(true);
    });
    document.addEventListener('keydown', aoPressionarTecla);
    dialogo.querySelector('[data-dialog-cancel]').focus();
});

document.addEventListener('click', e => {
    if (e.target.closest('[data-toast-close]')) {
        window.clearTimeout(toastTimeout);
        fecharAviso();
    }
});

try {
    const avisoPendente = JSON.parse(sessionStorage.getItem('diskobraAvisoPendente') || 'null');
    if (avisoPendente?.mensagem) {
        sessionStorage.removeItem('diskobraAvisoPendente');
        mostrarAviso(avisoPendente.mensagem, avisoPendente.tipo);
    }
} catch {
    // O navegador pode bloquear o sessionStorage; os avisos locais continuam disponíveis.
}

const lerResposta = async res => {
    try {
        return await res.json();
    } catch {
        return {};
    }
};

const getSessao = () => {
    try {
        return JSON.parse(localStorage.getItem('usuarioLogado') || 'null');
    } catch {
        return null;
    }
};

const getJson = async (url, opts) => {
    let res;
    try {
        res = await fetch(url, opts);
    } catch {
        throw new Error(`Não foi possível acessar a API em ${API_URL}. Confira se o backend está ativo e acessível nesta rede.`);
    }
    const data = await lerResposta(res);
    if (!res.ok) throw new Error(data.error || 'Erro ao conectar com o servidor.');
    return data;
};

const imagemUrl = caminho => {
    if (!caminho) return '';
    return /^https?:\/\//i.test(caminho)
        ? caminho
        : `${API_URL}${String(caminho).startsWith('/') ? '' : '/'}${caminho}`;
};

/* carrinho (localStorage) */
const CART_KEY = 'cart';
const getCart = () => {
    try {
        const raw = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
        return Array.isArray(raw)
            ? raw.filter(i => i && Number.isInteger(Number(i.cdProduto)) && Number(i.cdProduto) > 0)
            : [];
    } catch {
        return [];
    }
};
const setCart = cart => localStorage.setItem(CART_KEY, JSON.stringify(cart));
const addToCart = (produto, qtd = 1) => {
    const cart = getCart();
    const item = cart.find(i => Number(i.cdProduto) === Number(produto.cdProduto));
    const idLoja = Number(produto.idLoja ?? produto.loja?.idLoja);
    if (!Number.isInteger(idLoja) || idLoja <= 0) return 'invalid-store';
    if (cart.some(i => Number(i.idLoja) !== idLoja)) return 'different-store';
    const estoqueDisponivel = Number(produto.qtProdutoEstoque);
    const quantidadeNoCarrinho = (item?.qtProdutoRetirado || 0) + qtd;
    if (!Number.isInteger(estoqueDisponivel) || estoqueDisponivel <= 0 || quantidadeNoCarrinho > estoqueDisponivel) {
        return 'unavailable';
    }
    if (item) {
        item.qtProdutoRetirado += qtd;
        item.dsImagem = produto.dsImagem || item.dsImagem || null;
        item.qtProdutoEstoque = Number(produto.qtProdutoEstoque);
    } else {
        cart.push({
            cdProduto: Number(produto.cdProduto),
            noProduto: produto.noProduto,
            vlProdutoUnitario: Number(produto.vlProdutoUnitario),
            qtProdutoRetirado: qtd,
            qtProdutoEstoque: Number(produto.qtProdutoEstoque),
            idLoja,
            noLoja: produto.loja?.noLoja || '',
            dsImagem: produto.dsImagem || null
        });
    }
    setCart(cart);
    return 'added';
};

const produtosCache = new Map();
let produtoDetalhe = null;

const productEmoji = p => {
    const n = (p?.noProduto || '').toLowerCase();
    if (n.includes('cimento')) return '🧱';
    if (n.includes('tijolo')) return '🧱';
    if (n.includes('furadeira')) return '🪛';
    if (n.includes('parafusadeira')) return '🪛';
    if (n.includes('tinta')) return '🎨';
    if (n.includes('areia')) return '⛱️';
    if (n.includes('telha')) return '🏠';
    if (n.includes('ferro') || n.includes('aço')) return '🔩';
    if (n.includes('cano') || n.includes('tubo')) return '🔧';
    return '🛠️';
};

const imagemProdutoHtml = (produto, className = 'product-image') => produto?.dsImagem
    ? `<img class="${className}" src="${escapeHtml(imagemUrl(produto.dsImagem))}" alt="${escapeHtml(produto.noProduto || 'Imagem do produto')}" loading="lazy">`
    : productEmoji(produto);

const ligarCep = (input, preencher) => {
    if (!input) return;
    let ultimo = '';
    const buscar = async () => {
        const digits = input.value.replace(/\D/g, '');
        if (digits.length !== 8 || digits === ultimo) return;
        ultimo = digits;
        try {
            const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
            const dados = await res.json();
            if (dados.erro) {
                ultimo = '';
                return;
            }
            preencher(dados);
        } catch (err) {
            console.error('Erro ao buscar CEP:', err);
            ultimo = '';
        }
    };
    input.addEventListener('input', () => {
        let v = input.value.replace(/\D/g, '').slice(0, 8);
        if (v.length > 5) v = v.slice(0, 5) + '-' + v.slice(5);
        input.value = v;
        if (v.replace(/\D/g, '').length === 8) buscar();
    });
    input.addEventListener('blur', buscar);
};


/* cabeçalho */
const nav2Label = document.body.dataset.nav2 || 'MEU CARRINHO';
const nav2Href = document.body.dataset.nav2Url || (document.body.dataset.nav2 ? 'conta.html#pedidos' : 'carrinho.html');

const nav = dep
    ? [['MINHA LOJA', 'deposito-perfil.html'], ['ESTOQUE', 'deposito-estoque.html'], ['PEDIDOS', 'deposito-pedidos.html']]
    : [['PRODUTOS', 'produtos.html'], [nav2Label, nav2Href], ['DEPÓSITOS', 'depositos.html']];

const headerSlot = $('#hd');
const isAuthPage = /\/(login|cadastro|recuperar-senha)\.html$/i.test(location.pathname);

if (headerSlot) {
    if (dep || isAuthPage) {
        headerSlot.remove();
    } else {
        headerSlot.outerHTML = `<header class="hd">
            <a class="logo" href="produtos.html">
                <img src="img/LogotipoDiskObra.png" alt="DiskObra">
            </a>

            <nav>
                ${nav.map(n => `<a href="${n[1]}">${n[0]}</a>`).join('')}
            </nav>

            <form class="search" onsubmit="event.preventDefault();location.href='produtos.html?q='+encodeURIComponent(this.q.value)">
                <input name="q" placeholder="Busque o que procura aqui..." aria-label="Buscar">
                <button type="submit" aria-label="Buscar">
                    <img src="img/icons/search.png" alt="Buscar">
                </button>
            </form>

            <a class="user" href="conta.html" aria-label="Minha conta">👤</a>
        </header>`;
    }
}


/* menu lateral do depósito */
const sb = $('#sidebar');

if (sb) {
    sb.innerHTML = `
        ${[
            ['<img src="img/icons/plus.png" alt="Cadastrar produto" /> Cadastrar produto', 'deposito-cadastrar-produto.html'],
            ['<img src="img/icons/sales.png" alt="Pedidos" /> Pedidos', 'deposito-pedidos.html'],
            ['<img src="img/icons/in-transit.png" alt="Estoque" /> Estoque', 'deposito-estoque.html'],
            ['<img src="img/icons/factory.png" alt="Perfil" /> Perfil', 'deposito-perfil.html']
        ].map(l => `<a href="${l[1]}" class="${location.pathname.endsWith(l[1]) ? 'on' : ''}">${l[0]}</a>`).join('')}
        <a class="out" href="login.html" data-logout>Sair</a>
    `;
}

/* logotipo ao lado do título das páginas da loja */
if (dep) {
    const depTitle = document.querySelector('.dep > h1');

    if (depTitle && !depTitle.querySelector('.dep-brand')) {
        depTitle.classList.add('dep-page-title');
        depTitle.insertAdjacentHTML(
            'afterbegin',
            '<img class="dep-brand" src="img/LogotipoDiskObra.png" alt="DiskObra">'
        );
    }
}



/* produtos */
const g = $('#grid');
if (g) {
    const params = new URLSearchParams(location.search);
    const q = (params.get('q') || '').toLowerCase();
    const lojaId = Number(params.get('loja')) || null;
    const sessao = getSessao();
    const favoritos = new Set();

    const lojasProximas = $('#lojasProximas');
    if (sessao?.clienteId && lojasProximas) {
        lojasProximas.hidden = false;
        getJson(`${API_URL}/lojas/proximas/${sessao.clienteId}`, { cache: 'no-store' })
            .then(lojas => {
                const proximas = (Array.isArray(lojas) ? lojas : [])
                    .filter(loja =>
                        (typeof loja.distanciaKm === 'number' && Number.isFinite(loja.distanciaKm)) ||
                        (typeof loja.diferencaCep === 'number' && Number.isFinite(loja.diferencaCep))
                    )
                    .slice(0, 3);

                if (!proximas.length) {
                    $('#lojasProximasMensagem').textContent = 'Cadastre ou atualize seu CEP e endereço na conta para calcular as distâncias.';
                    $('#lojasProximasLista').innerHTML = '<a class="nearby-address-link" href="conta.html#enderecos">Atualizar meu endereço</a>';
                    return;
                }

                const usaDistanciaExata = proximas.some(loja => typeof loja.distanciaKm === 'number');
                $('#lojasProximasMensagem').textContent = usaDistanciaExata
                    ? 'Lojas ordenadas pela distância do endereço salvo na sua conta.'
                    : 'Lojas ordenadas aproximadamente pelo CEP cadastrado.';
                $('#lojasProximasLista').innerHTML = proximas.map(loja => {
                    const distancia = typeof loja.distanciaKm === 'number'
                        ? `${loja.distanciaKm.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
                        : `CEP ${escapeHtml(loja.enderecos?.find(endereco => endereco.nrCep)?.nrCep || 'não informado')}`;
                    return `<a class="nearby-store-card" href="produtos.html?loja=${Number(loja.idLoja)}">
                        <strong>${escapeHtml(loja.noLoja)}</strong>
                        <span>${distancia}</span>
                    </a>`;
                }).join('');
            })
            .catch(error => {
                console.error('Erro ao carregar lojas próximas:', error);
                $('#lojasProximasMensagem').textContent = 'Não foi possível calcular as lojas próximas agora.';
                $('#lojasProximasLista').innerHTML = '<a class="nearby-address-link" href="depositos.html">Ver todos os depósitos</a>';
            });
    }

    const render = produtos => {
        const lista = produtos.filter(p =>
            (!lojaId || Number(p.idLoja) === lojaId) &&
            (p.noProduto || '').toLowerCase().includes(q)
        );

        const info = $('#filterInfo');
        if (info) {
            if (lojaId) {
                const nome = produtos.find(p => Number(p.idLoja) === lojaId)?.loja?.noLoja || 'depósito selecionado';
                info.innerHTML = `Mostrando produtos de <b>${nome}</b> · <a href="produtos.html">ver todos os produtos</a>`;
            } else {
                info.textContent = '';
            }
        }

        g.innerHTML = lista.length ? lista.map(p => {
            produtosCache.set(Number(p.cdProduto), p);
            const fav = favoritos.has(Number(p.cdProduto));
            const disponivel = Number(p.qtProdutoEstoque) > 0;
            return `<article class="pc">
                <a class="img" href="produto.html?id=${p.cdProduto}">${imagemProdutoHtml(p)}</a>
                <div class="pc-top"><h3>${p.noProduto}</h3><button class="fav ${fav ? 'on' : ''}" data-fav="${p.cdProduto}" aria-label="Favoritar">${fav ? '♥' : '♡'}</button></div>
                <small class="loja">
    <a href="produtos.html?loja=${p.loja?.idLoja}" class="link-loja">
        ${p.loja?.noLoja || ''}
    </a>
</small>
                <div class="pr">${fmt(Number(p.vlProdutoUnitario))}</div>
                <small class="stock-status ${disponivel ? '' : 'unavailable'}">${disponivel ? `${Number(p.qtProdutoEstoque)} unidade(s) disponível(is)` : 'Produto indisponível'}</small>
                <button class="btn-or" data-add="${p.cdProduto}" ${disponivel ? '' : 'disabled'}>${disponivel ? 'Adicionar ao carrinho' : 'Indisponível'}</button>
            </article>`;
        }).join('') : '<p>Nenhum produto encontrado. Tente outro termo.</p>';
    };

    (async () => {
        if (sessao?.clienteId) {
            try {
                const favs = await getJson(`${API_URL}/clientes/${sessao.clienteId}/favoritos`);
                favs.forEach(f => favoritos.add(Number(f.cdProduto)));
            } catch (err) {
                console.error('Erro ao carregar favoritos:', err);
            }
        }
        try {
            render(await getJson(`${API_URL}/produtos`));
        } catch (err) {
            console.error(err);
            g.innerHTML = '<p>Não foi possível carregar os produtos. Verifique se o servidor está rodando.</p>';
        }
    })();
}

/* página de detalhe do produto */
if ($('.det') && !g) {
    const id = Number(new URLSearchParams(location.search).get('id'));
    if (!Number.isInteger(id) || id <= 0) {
        $('.det').innerHTML = '<p>Produto não encontrado.</p>';
    } else {
        (async () => {
            try {
                const p = await getJson(`${API_URL}/produtos/${id}`);
                produtoDetalhe = p;
                produtosCache.set(Number(p.cdProduto), p);
                $('#detImg').innerHTML = imagemProdutoHtml(p, 'detail-product-image');
                $('#detTitle').textContent = p.noProduto;
                $('#detPrice').textContent = fmt(Number(p.vlProdutoUnitario));
                const disponivel = Number(p.qtProdutoEstoque) > 0;
                $('#detInfo').innerHTML = `<b>Loja:</b> ${escapeHtml(p.loja?.noLoja || 'Não informada')}<br><b>Horário:</b> ${escapeHtml(resumoFuncionamento(p.loja))}<br><b>Feriados:</b> ${p.loja?.icAbreFeriados ? 'Abre' : 'Não abre'}<br><b>Estoque:</b> ${disponivel ? `${p.qtProdutoEstoque} unidade(s)` : '<span class="stock-status unavailable">Produto indisponível</span>'}`;
                const add = $('.det [data-add]');
                if (add) {
                    add.dataset.add = p.cdProduto;
                    add.disabled = !disponivel;
                    add.textContent = disponivel ? 'Adicionar ao carrinho' : 'Indisponível';
                }
                document.title = p.noProduto + ' · DiskObra';

                const favBtn = $('#detFav');
                if (favBtn) {
                    favBtn.dataset.fav = p.cdProduto;
                    const sessao = getSessao();
                    if (sessao?.clienteId) {
                        try {
                            const favs = await getJson(`${API_URL}/clientes/${sessao.clienteId}/favoritos`);
                            if (favs.some(f => Number(f.cdProduto) === Number(p.cdProduto))) {
                                favBtn.classList.add('on');
                                favBtn.textContent = '♥';
                            }
                        } catch (err) {
                            console.error('Erro ao carregar favorito:', err);
                        }
                    }
                }
            } catch (err) {
                console.error(err);
                $('.det').innerHTML = '<p>Não foi possível carregar este produto.</p>';
            }
        })();
    }
}

document.addEventListener('click', async e => {
    const add = e.target.closest('[data-add]');
    if (add) {
        let id = Number(add.dataset.add);
        if (!id && produtoDetalhe) id = Number(produtoDetalhe.cdProduto);
        const produto = produtosCache.get(id) || (produtoDetalhe && Number(produtoDetalhe.cdProduto) === id ? produtoDetalhe : null);
        if (produto) {
            const resultado = addToCart(produto);
            if (resultado !== 'added') {
                const mensagem = resultado === 'different-store'
                    ? 'Seu carrinho já tem produtos de outra loja. Finalize ou esvazie o carrinho antes de comprar em uma loja diferente.'
                    : resultado === 'invalid-store'
                        ? 'Não foi possível identificar a loja deste produto. Atualize a página e tente novamente.'
                        : Number(produto.qtProdutoEstoque) > 0
                            ? `Há somente ${produto.qtProdutoEstoque} unidade(s) disponível(is) deste produto.`
                            : 'Produto indisponível no momento.';
                mostrarAviso(mensagem, 'warning');
                return;
            }
            add.textContent = 'Adicionado ✓';
            setTimeout(() => { add.textContent = 'Adicionar ao carrinho'; }, 1200);
        }
    }

    const fav = e.target.closest('[data-fav]');
    if (fav) {
        e.preventDefault();
        const sessao = getSessao();
        if (!sessao?.clienteId) {
            avisarNaProximaPagina('Entre na sua conta para favoritar produtos.', 'warning');
            location.href = 'login.html';
            return;
        }
        const id = Number(fav.dataset.fav);
        const ativo = fav.classList.toggle('on');
        fav.textContent = ativo ? '♥' : '♡';
        try {
            if (ativo) {
                await fetch(`${API_URL}/clientes/${sessao.clienteId}/favoritos`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ cdProduto: id })
                });
            } else {
                await fetch(`${API_URL}/clientes/${sessao.clienteId}/favoritos/${id}`, { method: 'DELETE' });
            }
        } catch (err) {
            console.error('Erro ao atualizar favorito:', err);
        }
    }

    const unfav = e.target.closest('[data-unfav]');
    if (unfav) {
        e.preventDefault();
        const sessao = getSessao();
        if (!sessao?.clienteId) return;
        const id = Number(unfav.dataset.unfav);
        try {
            await fetch(`${API_URL}/clientes/${sessao.clienteId}/favoritos/${id}`, { method: 'DELETE' });
            const card = unfav.closest('.pc');
            if (card) card.remove();
            const box = $('#accFavoritos');
            if (box && !box.querySelector('.pc')) box.innerHTML = '<p>Você ainda não tem produtos favoritos.</p>';
        } catch (err) {
            console.error('Erro ao remover favorito:', err);
        }
    }

    const o = e.target.closest('.ord .top');
    if (o) o.parentElement.classList.toggle('open');
});

/* carrinho */
const ct = $('#cart');
if (ct) {
    const sessao = getSessao();

    const draw = () => {
        const cart = getCart();
        ct.innerHTML = cart.length ? cart.map((c, i) => `<tr class="cart-item-row">
    <td data-label="Produto">
        <span class="th">${imagemProdutoHtml(c, 'cart-product-image')}</span>
        <span class="cart-product-name">${c.noProduto}</span>
    </td>
    <td data-label="Preço">${fmt(Number(c.vlProdutoUnitario))}</td>
    <td data-label="Quantidade">
        <div class="qty">
            <button data-m="${i}" aria-label="Diminuir">−</button>
            <span>${c.qtProdutoRetirado}</span>
            <button data-p="${i}" aria-label="Aumentar">+</button>
        </div>
    </td>
    <td data-label="Total"><b>${fmt(Number(c.vlProdutoUnitario) * c.qtProdutoRetirado)}</b></td>
    <td data-label="Remover">
        <button class="del" data-d="${i}" aria-label="Remover">🗑</button>
    </td>
</tr>`).join('') : '<tr><td colspan="5">Seu carrinho está vazio. Escolha produtos para começar.</td></tr>';

        const sub = cart.reduce((s, c) => s + Number(c.vlProdutoUnitario) * c.qtProdutoRetirado, 0);
        const retirada = $('#pagamento')?.value === 'retirada';
        $('#secaoEntrega').hidden = retirada;
        $('#retiradaInfo').hidden = !retirada;
        $('#sub').textContent = fmt(sub);
        $('#tot').textContent = fmt(sub);
    };

    $('#pagamento')?.addEventListener('change', draw);

    ct.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        const cart = getCart();
        const i = Number(b.dataset.m ?? b.dataset.p ?? b.dataset.d);
        if (Number.isNaN(i) || !cart[i]) return;
        if (b.dataset.m !== undefined && cart[i].qtProdutoRetirado > 1) cart[i].qtProdutoRetirado--;
        if (b.dataset.p !== undefined) {
            const limiteEstoque = Number(cart[i].qtProdutoEstoque);
            if (!Number.isInteger(limiteEstoque) || limiteEstoque < 0) {
                return mostrarAviso('Não foi possível confirmar o estoque deste produto. Atualize o catálogo e tente novamente.', 'warning');
            }
            if (cart[i].qtProdutoRetirado >= limiteEstoque) {
                return mostrarAviso(`Há somente ${limiteEstoque} unidade(s) disponível(is) deste produto.`, 'warning');
            }
            cart[i].qtProdutoRetirado++;
        }
        if (b.dataset.d !== undefined) cart.splice(i, 1);
        setCart(cart);
        draw();
    });

    ligarCep($('#cep'), dados => {
        $('#endEndereco').value = dados.logradouro || '';
        $('#endCidade').value = dados.localidade || '';
        $('#endUf').value = dados.uf || '';
        $('#endNumero').focus();
    });

    if (sessao?.clienteId) {
        getJson(`${API_URL}/clientes/${sessao.clienteId}`)
            .then(cliente => {
                const end = cliente.enderecos?.[0];
                if (!end) return;
                $('#cep').value = end.nrCep || '';
                $('#endEndereco').value = end.noEndereco || '';
                $('#endNumero').value = end.nrNumero || '';
                $('#endCidade').value = end.noCidade || '';
                $('#endUf').value = end.sgUf || '';
            })
            .catch(() => { });
    }

    $('#buy').onclick = async () => {
        const cart = getCart();
        if (!cart.length) return mostrarAviso('Adicione produtos ao carrinho.', 'warning');
        if (!sessao?.clienteId) {
            avisarNaProximaPagina('Faça login como cliente para finalizar a compra.', 'warning');
            location.href = 'login.html';
            return;
        }

        const retirada = $('#pagamento').value === 'retirada';
        const tpPagamento = retirada ? 'Pagar na retirada' : 'Pagar na entrega';
        const noEndereco = $('#endEndereco').value.trim();
        const nrNumero = $('#endNumero').value.trim();
        const nrCep = $('#cep').value.replace(/\D/g, '');
        const noCidade = $('#endCidade').value.trim();
        const sgUf = $('#endUf').value.trim().toUpperCase();

        if (!retirada && (!noEndereco || !noCidade || sgUf.length !== 2)) {
            return mostrarAviso('Preencha o endereço de entrega (endereço, cidade e UF).', 'warning');
        }

        $('#buy').disabled = true;
        $('#buy').textContent = 'Enviando...';
        const feedback = $('#checkoutFeedback');
        feedback.textContent = '';
        feedback.className = 'checkout-feedback';

        try {
            // Atualiza o saldo antes do checkout; a API ainda valida novamente dentro da transação.
            const produtosAtuais = await getJson(`${API_URL}/produtos`);
            const indisponiveis = [];
            for (const item of cart) {
                const produtoAtual = produtosAtuais.find(produto => Number(produto.cdProduto) === Number(item.cdProduto));
                const estoqueAtual = produtoAtual ? Number(produtoAtual.qtProdutoEstoque) : 0;
                item.qtProdutoEstoque = Number.isInteger(estoqueAtual) && estoqueAtual >= 0 ? estoqueAtual : 0;
                if (produtoAtual) {
                    item.idLoja = Number(produtoAtual.idLoja);
                    item.noLoja = produtoAtual.loja?.noLoja || item.noLoja || '';
                }
                if (!produtoAtual || item.qtProdutoRetirado > item.qtProdutoEstoque) {
                    indisponiveis.push(`${item.noProduto || produtoAtual?.noProduto || 'Produto'}: solicitado ${item.qtProdutoRetirado}, disponível ${item.qtProdutoEstoque}`);
                }
            }
            setCart(cart);
            const idsLojasCarrinho = [...new Set(cart.map(item => Number(item.idLoja)).filter(id => Number.isInteger(id) && id > 0))];
            if (idsLojasCarrinho.length > 1) {
                draw();
                throw new Error('Cada compra pode conter produtos de apenas uma loja. Remova os produtos das outras lojas para continuar.');
            }
            if (indisponiveis.length) {
                draw();
                throw new Error(`Estoque insuficiente no momento. ${indisponiveis.join('; ')}. Ajuste as quantidades e tente novamente.`);
            }

            const idsLojas = [...new Set(cart.map(item => Number(item.idLoja)).filter(Number.isInteger))];
            if (idsLojas.length !== 1) {
                throw new Error('Não foi possível identificar uma única loja para esta compra. Atualize o carrinho e tente novamente.');
            }
            const lojas = await getJson(`${API_URL}/lojas`);
            const lojasSelecionadas = idsLojas.map(id => lojas.find(loja => Number(loja.idLoja) === id));
            if (lojasSelecionadas.some(loja => !loja)) {
                throw new Error('Não foi possível localizar uma das lojas do carrinho. Atualize a página e tente novamente.');
            }
            const destinatarios = lojasSelecionadas.map(loja => {
                const telefone = String(loja.telefones?.[0]?.nrTelefone || '').replace(/\D/g, '');
                const whatsapp = telefone.startsWith('55') && [12, 13].includes(telefone.length)
                    ? telefone
                    : [10, 11].includes(telefone.length) ? `55${telefone}` : null;
                return { loja, whatsapp };
            });

            const resultado = await getJson(`${API_URL}/pedidos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    idCliente: sessao.clienteId,
                    itens: cart.map(c => ({
                        cdProduto: Number(c.cdProduto),
                        qtProdutoRetirado: c.qtProdutoRetirado,
                        vlTotalProduto: Number(c.vlProdutoUnitario) * c.qtProdutoRetirado
                    })),
                    tpPagamento,
                    noEnderecoEntrega: retirada ? '' : noEndereco,
                    nrNumeroEntrega: retirada ? '' : nrNumero,
                    nrCepEntrega: retirada ? '' : nrCep,
                    noCidadeEntrega: retirada ? '' : noCidade,
                    sgUfEntrega: retirada ? '' : sgUf
                })
            });

            const idPedido = resultado.venda?.idVenda;
            if (!idPedido) throw new Error('O pedido foi criado, mas não recebemos o número do pedido.');

            const linksWhatsApp = destinatarios.filter(({ whatsapp }) => whatsapp).map(({ loja, whatsapp }) => {
                const itensLoja = cart.filter(item => Number(item.idLoja) === Number(loja.idLoja));
                const itensEsgotados = (resultado.estoqueEsgotado || []).filter(item => Number(item.idLoja) === Number(loja.idLoja));
                const subtotalLoja = itensLoja.reduce((soma, item) => soma + Number(item.vlProdutoUnitario) * Number(item.qtProdutoRetirado), 0);
                const listaItens = itensLoja.map(item => `- ${item.qtProdutoRetirado}x ${item.noProduto}: ${fmt(Number(item.vlProdutoUnitario) * Number(item.qtProdutoRetirado))}`).join('\n');
                const mensagem = [
                    `Olá, ${loja.noLoja}! Fiz um pedido pelo DiskObra.`,
                    `Pedido #${idPedido}`,
                    `Cliente: ${sessao.nome || sessao.email}`,
                    `Pagamento: ${tpPagamento}`,
                    retirada ? 'Retirada na loja.' : `Entrega: ${noEndereco}, ${nrNumero} - ${noCidade}/${sgUf}.`,
                    '',
                    'Itens desta loja:',
                    listaItens,
                    `Subtotal: ${fmt(subtotalLoja)}`,
                    ...(itensEsgotados.length ? ['', `⚠️ AVISO: estoque zerado para ${itensEsgotados.map(item => item.noProduto).join(', ')}. Reponha quando possível.`] : []),
                    '',
                    'Por favor, confirme a disponibilidade e combine comigo a forma de pagamento e o horário/prazo.'
                ].join('\n');
                return `<a id="btn-checkout-whatsapp" class="btn-or" href="https://wa.me/${whatsapp}?text=${encodeURIComponent(mensagem)}" target="_blank" rel="noopener noreferrer">Enviar pedido para ${escapeHtml(loja.noLoja)} no WhatsApp</a>`;
            }).join('');

            setCart([]);
            draw();
            const avisoEstoque = (resultado.estoqueEsgotado || []).length
                ? `<p class="stock-alert">Atenção: o estoque de ${escapeHtml(resultado.estoqueEsgotado.map(item => item.noProduto).join(', '))} zerou. Seu pedido foi registrado; ${linksWhatsApp ? 'avise a loja pelo botão do WhatsApp abaixo.' : 'confirme a disponibilidade diretamente com a loja.'}</p>`
                : '';
            const contatoLoja = linksWhatsApp
                ? `<p>Abra o WhatsApp da loja e toque em Enviar:</p><div class="checkout-links">${linksWhatsApp}</div>`
                : '<p>Seu pedido foi registrado, mas a loja ainda não cadastrou um WhatsApp válido. Acompanhe o pedido na sua conta.</p>';
            feedback.innerHTML = `<div class="checkout-success"><b>Pedido #${Number(idPedido)} criado.</b><p>${tpPagamento}. O pagamento só será confirmado depois que a loja conferir o recebimento.</p>${avisoEstoque}${contatoLoja}<a href="conta.html#pedidos">Ver meus pedidos</a></div>`;
            feedback.classList.add('success');
            $('#buy').textContent = 'Pedido realizado';
            feedback.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch (err) {
            feedback.textContent = err.message || 'Não foi possível finalizar o pedido.';
            feedback.classList.add('error');
            $('#buy').disabled = false;
            $('#buy').textContent = 'Finalizar compra';
        }
    };

    draw();
}

/* depósitos cadastrados */
const depList = $('#depList');
if (depList) {
    const carregarDepositos = async () => {
        depList.innerHTML = '<p>Carregando depósitos...</p>';
        try {
            const sessao = getSessao();

            const urlLojas = sessao?.clienteId
                ? `${API_URL}/lojas/proximas/${sessao.clienteId}`
                : `${API_URL}/lojas`;

            const lojas = await getJson(urlLojas, { cache: 'no-store' });
            if (!lojas.length) {
                depList.innerHTML = '<p>Nenhum depósito cadastrado ainda.</p>';
                return;
            }
            depList.innerHTML = lojas.map((l, indice) => {
                const distanciaKm = typeof l.distanciaKm === 'number'
                    && Number.isFinite(l.distanciaKm)
                    ? l.distanciaKm
                    : null;

                const distanciaTexto = distanciaKm !== null
                    ? `${distanciaKm.toLocaleString('pt-BR', {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1
                    })} km`
                    : null;
                const end = l.enderecos?.[0];
                const cepTexto = typeof l.diferencaCep === 'number' && end?.nrCep
                    ? `CEP ${escapeHtml(end.nrCep)} · proximidade aproximada`
                    : null;
                const endereco = end
                    ? `${[end.noEndereco, end.nrNumero].filter(Boolean).join(', ')} - ${end.noCidade} - ${end.sgUf}${end.nrCep ? ' · CEP ' + end.nrCep : ''}`
                    : 'Endereço não informado';
                const tel = l.telefones?.[0]?.nrTelefone || 'Telefone não informado';
                const qtd = l.produtos?.length || 0;
                const logo = l.dsLogo
                    ? `<img src="${escapeHtml(imagemUrl(l.dsLogo))}" alt="Logotipo de ${escapeHtml(l.noLoja)}">`
                    : '🏬';
                return `<article class="dep-card">
                    <div class="dep-head">
                        <div class="dep-av">${logo}</div>
                        <div><h3>${l.noLoja}</h3><small>CNPJ: ${l.nrCnpj || 'não informado'}</small></div>
                    </div>
                    <p class="dep-line"><img src="img/icons/address.png" alt="Localização"> ${endereco}</p>
                    <p class="dep-line"><img src="img/icons/phone.png" alt="Telefone"> ${tel}</p>
                    <p class="dep-line"><span aria-hidden="true">🕒</span> ${escapeHtml(resumoFuncionamento(l))} · ${l.icAbreFeriados ? 'Abre' : 'Não abre'} em feriados</p>
                    ${distanciaTexto !== null || cepTexto !== null
                        ? `<p class="dep-line">
        <span aria-hidden="true">📍</span>
        ${distanciaTexto || cepTexto}${indice === 0 ? ' · Loja mais próxima' : ''}
    </p>`
                        : ''}

<div class="dep-foot">
    <span class="tag t-ok">${qtd} produto(s)</span>
    <a class="btn-or" href="produtos.html?loja=${l.idLoja}">Ver produtos</a>
</div>
                </article>`;
            }).join('');
        } catch (err) {
            console.error('Erro ao carregar depósitos:', err);
            depList.innerHTML = '<p>Não foi possível carregar os depósitos.</p>';
        }
    };

    $('#atualizarDepositos')?.addEventListener('click', carregarDepositos);
    window.addEventListener('pageshow', event => {
        if (event.persisted) carregarDepositos();
    });
    carregarDepositos();
}

/* formulários de autenticação conectados ao Backend */

$$('form[data-auth], #formLogin, #formCadastro').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault();
    const m = $('.msg', f);
    if (m) m.textContent = '';
    $$('.fld', f).forEach(x => x.classList.remove('err'));

    const bad = $$('input[required]', f).find(i => !i.value.trim());
    if (bad) {
        bad.parentElement.classList.add('err');
        bad.focus();
        if (m) m.textContent = 'Preencha todos os campos.';
        return;
    }

    const data = Object.fromEntries(new FormData(f).entries());
    const isLogin = f.id === 'formLogin' || location.pathname.includes('login');
    const isDeposito = f.id === 'formDeposito' || location.pathname.includes('cadastro-deposito');

    try {
        if (isLogin) {
            const res = await fetch(`${API_URL}/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: data.email, senha: data.senha })
            });

            const result = await lerResposta(res);
            if (!res.ok) throw new Error(result.error || 'E-mail ou senha inválidos');

            localStorage.setItem('usuarioLogado', JSON.stringify(result));

            if (result.tipoUsuario === 'DONO_LOJA') {
                location.href = 'deposito-perfil.html';
            } else if (result.tipoUsuario === 'ADMIN') {
                location.href = 'admin-dashboard.html';
            } else {
                location.href = 'produtos.html';
            }
        } else {
            if (data.senha !== data.senhaConfirma) {
                throw new Error('As senhas não conferem.');
            }

            const payload = isDeposito
                ? {
                    tipoUsuario: 'DONO_LOJA',
                    nomeLoja: data.nomeLoja,
                    cnpj: data.cnpj,
                    email: data.email,
                    senha: data.senha,
                    nrTelefone: data.nrTelefone || '',
                    noEndereco: data.noEndereco || '',
                    noCidade: data.noCidade || '',
                    sgUf: (data.sgUf || '').toUpperCase()
                }
                : {
                    tipoUsuario: 'CLIENTE',
                    nome: data.nome,
                    email: data.email,
                    senha: data.senha,
                    cpf: (data.cpf || '').replace(/\D/g, ''),
                    nrTelefone: data.nrTelefone || ''
                };

            const res = await fetch(`${API_URL}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const result = await lerResposta(res);
            if (!res.ok) throw new Error(result.error || 'Erro ao cadastrar');

            avisarNaProximaPagina(isDeposito
                ? 'Depósito cadastrado com sucesso! Faça login para continuar.'
                : 'Cadastro realizado com sucesso! Faça login para continuar.', 'success');
            location.href = 'login.html';
        }
    } catch (err) {
        console.error('Erro no login/cadastro:', err);
        if (m) m.textContent = err.message;
        else mostrarAviso(err.message, 'error');
    }
}));

const formRecuperarSenha = $('#formRecuperarSenha');
if (formRecuperarSenha) {
    const feedback = $('#feedbackRecuperacao');
    const linkDev = $('#linkRedefinicaoDev');
    formRecuperarSenha.addEventListener('submit', async e => {
        e.preventDefault();
        const botao = formRecuperarSenha.querySelector('[type="submit"]');
        const identificador = $('#identificadorRecuperacao').value.trim();
        feedback.textContent = '';
        feedback.className = 'msg';
        linkDev.hidden = true;
        botao.disabled = true;
        try {
            const resultado = await getJson(`${API_URL}/auth/solicitar-redefinicao`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ identificador })
            });
            feedback.textContent = resultado.message || 'Se os dados corresponderem a uma conta, enviaremos as instruções para o e-mail cadastrado.';
            feedback.classList.add('success');
            if (resultado.resetUrl) {
                linkDev.href = resultado.resetUrl;
                linkDev.hidden = false;
            }
        } catch (error) {
            feedback.textContent = error.message || 'Não foi possível solicitar a redefinição.';
            feedback.classList.add('error');
        } finally {
            botao.disabled = false;
        }
    });
}

const formRedefinirSenha = $('#formRedefinirSenha');
if (formRedefinirSenha) {
    const feedback = $('#feedbackRedefinicao');
    const botao = formRedefinirSenha.querySelector('[type="submit"]');
    const token = new URLSearchParams(location.search).get('token') || '';
    if (!token) {
        feedback.textContent = 'Link inválido. Solicite uma nova redefinição de senha.';
        feedback.className = 'msg error';
        botao.disabled = true;
    }
    formRedefinirSenha.addEventListener('submit', async e => {
        e.preventDefault();
        const novaSenha = $('#novaSenha').value;
        const confirmarNovaSenha = $('#confirmarNovaSenha').value;
        feedback.textContent = '';
        feedback.className = 'msg';
        if (!token) return;
        if (novaSenha.length < 8) {
            feedback.textContent = 'A senha precisa ter pelo menos 8 caracteres.';
            feedback.classList.add('error');
            return;
        }
        if (novaSenha !== confirmarNovaSenha) {
            feedback.textContent = 'As senhas não conferem.';
            feedback.classList.add('error');
            return;
        }

        botao.disabled = true;
        try {
            const resultado = await getJson(`${API_URL}/auth/redefinir-senha`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, novaSenha })
            });
            feedback.textContent = resultado.message || 'Senha redefinida com sucesso. Você já pode entrar com a nova senha.';
            feedback.classList.add('success');
            formRedefinirSenha.reset();
        } catch (error) {
            feedback.textContent = error.message || 'Não foi possível redefinir a senha.';
            feedback.classList.add('error');
            botao.disabled = false;
        }
    });
}

/* cadastro de produto da loja */
const comprimirImagem = arquivo => new Promise((resolve, reject) => {
    if (!arquivo || !/^image\/(jpeg|png|webp)$/i.test(arquivo.type)) {
        reject(new Error('Escolha uma imagem JPG, PNG ou WEBP.'));
        return;
    }
    if (arquivo.size > 12 * 1024 * 1024) {
        reject(new Error('A imagem original deve ter no máximo 12 MB.'));
        return;
    }

    const url = URL.createObjectURL(arquivo);
    const imagem = new Image();
    imagem.onload = () => {
        URL.revokeObjectURL(url);
        const maxLado = 1280;
        const escala = Math.min(1, maxLado / Math.max(imagem.naturalWidth, imagem.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(imagem.naturalWidth * escala));
        canvas.height = Math.max(1, Math.round(imagem.naturalHeight * escala));
        const contexto = canvas.getContext('2d');
        if (!contexto) {
            reject(new Error('Não foi possível preparar a imagem neste navegador.'));
            return;
        }
        contexto.fillStyle = '#fff';
        contexto.fillRect(0, 0, canvas.width, canvas.height);
        contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => {
            if (!blob) {
                reject(new Error('Não foi possível comprimir a imagem.'));
                return;
            }
            const leitor = new FileReader();
            leitor.onload = () => resolve(leitor.result);
            leitor.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
            leitor.readAsDataURL(blob);
        }, 'image/jpeg', 0.82);
    };
    imagem.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('O arquivo escolhido não é uma imagem válida.'));
    };
    imagem.src = url;
});

const formProduto = $('#formProduto');
if (formProduto) {
    const sessao = getSessao();
    const mensagem = $('#produtoMensagem');
    const botao = $('#salvarProduto');
    const campoImagem = $('#produtoImagem');
    const preview = $('#produtoImagemPreview');
    const previewImg = $('#produtoImagemPreviewImg');
    let produtoIdAtual = Number(new URLSearchParams(location.search).get('id')) || null;
    let produtoExistente = null;
    let previewObjectUrl = null;
    const mostrarMensagem = (texto, tipo = 'error') => {
        mensagem.textContent = texto;
        mensagem.className = `msg ${tipo}`;
    };

    const mostrarPreview = (src, alt = 'Pré-visualização do produto') => {
        if (previewObjectUrl && previewObjectUrl !== src) URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = src.startsWith('blob:') ? src : null;
        previewImg.src = src;
        previewImg.alt = alt;
        preview.hidden = false;
    };

    const esconderPreview = () => {
        if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = null;
        previewImg.removeAttribute('src');
        preview.hidden = true;
    };

    if (sessao?.tipoUsuario !== 'DONO_LOJA' || !Number.isInteger(Number(sessao?.lojaId)) || Number(sessao?.lojaId) <= 0) {
        mostrarMensagem('Entre como dono da loja para cadastrar ou editar produtos.');
    } else if (produtoIdAtual) {
        botao.disabled = true;
        botao.textContent = 'Carregando produto...';
        getJson(`${API_URL}/produtos/${produtoIdAtual}`).then(produto => {
            if (Number(produto.idLoja) !== Number(sessao.lojaId)) {
                throw new Error('Este produto não pertence à sua loja.');
            }
            produtoExistente = produto;
            $('#produtoPageTitle').textContent = 'EDITAR PRODUTO';
            document.title = `Editar ${produto.noProduto} · DiskObra`;
            $('#produtoNome').value = produto.noProduto || '';
            $('#produtoPreco').value = String(produto.vlProdutoUnitario ?? '').replace('.', ',');
            $('#produtoEstoque').value = String(produto.qtProdutoEstoque ?? 0);
            botao.textContent = 'Salvar alterações';
            if (produto.dsImagem) mostrarPreview(imagemUrl(produto.dsImagem), `Imagem atual de ${produto.noProduto}`);
        }).catch(error => {
            console.error('Erro ao carregar produto para edição:', error);
            mostrarMensagem(`${error.message} (API ${API_URL})`);
            botao.textContent = 'Salvar alterações';
        }).finally(() => {
            botao.disabled = false;
        });
    }

    campoImagem.addEventListener('change', () => {
        const arquivo = campoImagem.files?.[0];
        if (!arquivo) {
            if (!produtoExistente?.dsImagem) esconderPreview();
            return;
        }
        if (!/^image\/(jpeg|png|webp)$/i.test(arquivo.type)) {
            campoImagem.value = '';
            mostrarMensagem('Escolha uma imagem JPG, PNG ou WEBP.');
            return;
        }
        mostrarPreview(URL.createObjectURL(arquivo), `Pré-visualização de ${arquivo.name}`);
        mensagem.textContent = '';
    });

    formProduto.addEventListener('submit', async e => {
        e.preventDefault();
        const lojaId = Number(sessao?.lojaId);
        if (sessao?.tipoUsuario !== 'DONO_LOJA' || !Number.isInteger(lojaId) || lojaId <= 0) {
            mostrarMensagem('Sua sessão não está vinculada a uma loja. Saia e entre novamente como dono da loja.');
            return;
        }

        const noProduto = $('#produtoNome').value.trim();
        const vlProdutoUnitario = parsePrice($('#produtoPreco').value);
        const qtProdutoEstoque = Number($('#produtoEstoque').value);
        if (!noProduto || noProduto.length > 200) {
            mostrarMensagem('Informe o nome do produto (máximo de 200 caracteres).');
            $('#produtoNome').focus();
            return;
        }
        if (!Number.isFinite(vlProdutoUnitario) || vlProdutoUnitario <= 0) {
            mostrarMensagem('Informe um preço válido maior que zero.');
            $('#produtoPreco').focus();
            return;
        }
        if (!Number.isInteger(qtProdutoEstoque) || qtProdutoEstoque < 0) {
            mostrarMensagem('Informe uma quantidade inteira igual ou maior que zero.');
            $('#produtoEstoque').focus();
            return;
        }

        botao.disabled = true;
        botao.textContent = 'Salvando...';
        mensagem.textContent = '';
        try {
            const arquivoImagem = campoImagem.files?.[0] || null;
            const dataUrlImagem = arquivoImagem ? await comprimirImagem(arquivoImagem) : null;
            const editando = Boolean(produtoIdAtual);
            const resultado = await getJson(editando ? `${API_URL}/produtos/${produtoIdAtual}` : `${API_URL}/produtos`, {
                method: editando ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(editando
                    ? { noProduto, vlProdutoUnitario, qtProdutoEstoque }
                    : { idLoja: lojaId, noProduto, vlProdutoUnitario, qtProdutoEstoque })
            });

            const produtoSalvo = editando ? resultado.produto : resultado.novoProduto;
            const idProduto = Number(produtoSalvo?.cdProduto || produtoIdAtual);
            if (!idProduto) throw new Error('O produto foi salvo, mas não recebemos o identificador para a imagem.');
            if (!editando) {
                produtoIdAtual = idProduto;
                produtoExistente = produtoSalvo;
                history.replaceState(null, '', `${location.pathname}?id=${idProduto}`);
                $('#produtoPageTitle').textContent = 'EDITAR PRODUTO';
                document.title = `Editar ${noProduto} · DiskObra`;
            }

            if (dataUrlImagem) {
                try {
                    const upload = await getJson(`${API_URL}/produtos/${idProduto}/imagem`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ idLoja: lojaId, dataUrl: dataUrlImagem })
                    });
                    produtoExistente = { ...(produtoExistente || {}), ...produtoSalvo, dsImagem: upload.dsImagem };
                    mostrarPreview(imagemUrl(upload.dsImagem), `Imagem de ${noProduto}`);
                    campoImagem.value = '';
                } catch (errorImagem) {
                    mostrarMensagem(`Os dados foram salvos, mas a imagem não foi enviada: ${errorImagem.message}`, 'error');
                    return;
                }
            }

            if (editando) {
                produtoExistente = { ...(produtoExistente || {}), ...produtoSalvo };
                botao.textContent = 'Salvar alterações';
                mostrarMensagem('Produto atualizado com sucesso.', 'success');
            } else {
                formProduto.reset();
                esconderPreview();
                produtoIdAtual = null;
                produtoExistente = null;
                history.replaceState(null, '', location.pathname);
                $('#produtoPageTitle').textContent = 'CADASTRAR NOVO PRODUTO';
                document.title = 'Cadastrar produto · DiskObra';
                mostrarMensagem('Produto cadastrado e adicionado ao estoque.', 'success');
            }
        } catch (error) {
            console.error('Erro ao salvar produto:', error);
            mostrarMensagem(`${error.message} (loja ${lojaId}; API ${API_URL})`);
        } finally {
            botao.disabled = false;
            botao.textContent = produtoIdAtual ? 'Salvar alterações' : 'Cadastrar produto';
        }
    });
}

/* estoque do dono da loja */
const estoqueLista = $('#estoqueLista');
if (estoqueLista) {
    const sessao = getSessao();
    const mensagem = $('#estoqueMensagem');
    const estoqueAlertas = $('#estoqueAlertas');
    const lojaId = Number(sessao?.lojaId);
    const limiteEstoqueBaixo = 5;
    const produtos = new Map();
    const mostrarMensagem = (texto, tipo = '') => {
        mensagem.textContent = texto;
        mensagem.className = `store-message ${tipo}`.trim();
    };

    const renderizarAlertas = lista => {
        if (!estoqueAlertas) return;
        const semEstoque = lista.filter(produto => Number(produto.qtProdutoEstoque) <= 0);
        const acabando = lista.filter(produto => {
            const quantidade = Number(produto.qtProdutoEstoque);
            return quantidade > 0 && quantidade <= limiteEstoqueBaixo;
        });
        const alertas = [
            ...semEstoque.map(produto => ({ produto, indisponivel: true })),
            ...acabando.map(produto => ({ produto, indisponivel: false })),
        ];

        estoqueAlertas.innerHTML = `
            <div class="inventory-alerts-head">
                <div>
                    <h3>Produtos precisando de atenção</h3>
                    <p>Estoque baixo: ${limiteEstoqueBaixo} unidades ou menos.</p>
                </div>
                <div class="inventory-alert-counts">
                    <span class="inventory-count-low">${acabando.length} acabando</span>
                    <span class="inventory-count-empty">${semEstoque.length} indisponível(is)</span>
                </div>
            </div>
            ${alertas.length ? `<div class="inventory-alert-list">${alertas.map(({ produto, indisponivel }) => `
                <article class="inventory-alert-item ${indisponivel ? 'is-empty' : 'is-low'}">
                    <div>
                        <b>${escapeHtml(produto.noProduto)}</b>
                        <span>${indisponivel ? 'Indisponível — estoque zerado' : `Acabando — restam ${Number(produto.qtProdutoEstoque)} unidade(s)`}</span>
                    </div>
                    <a href="deposito-cadastrar-produto.html?id=${Number(produto.cdProduto)}">Repor estoque</a>
                </article>`).join('')}</div>` : `<p class="inventory-all-good">${lista.length ? 'Nenhum produto acabando ou indisponível.' : 'Cadastre produtos para acompanhar os alertas de estoque.'}</p>`}
        `;
    };

    const carregarEstoque = async () => {
        if (sessao?.tipoUsuario !== 'DONO_LOJA' || !Number.isInteger(lojaId) || lojaId <= 0) {
            mostrarMensagem('Esta conta não está vinculada a uma loja. Saia e entre novamente como dono da loja.', 'error');
            return;
        }
        mostrarMensagem('Carregando estoque...');
        estoqueLista.innerHTML = '';
        try {
            const loja = await getJson(`${API_URL}/lojas/${lojaId}`);
            const lista = Array.isArray(loja.produtos) ? loja.produtos : [];
            produtos.clear();
            lista.forEach(produto => produtos.set(Number(produto.cdProduto), produto));
            renderizarAlertas(lista);
            if (!lista.length) {
                mostrarMensagem('Nenhum produto cadastrado. Use “Cadastrar produto” para adicionar o primeiro.');
                return;
            }
            mostrarMensagem(`${lista.length} produto(s) no estoque.`, 'success');
            estoqueLista.innerHTML = lista.map(produto => `
                <article class="inventory-item">
                    <div class="inventory-thumb">${imagemProdutoHtml(produto, 'inventory-product-image')}</div>
                    <div class="inventory-main">
                        <h3>${escapeHtml(produto.noProduto)}</h3>
                        <p>${fmt(Number(produto.vlProdutoUnitario))} · Estoque: <b>${Number(produto.qtProdutoEstoque)}</b></p>
                    </div>
                    <div class="inventory-actions">
                        <a class="btn-or" href="deposito-cadastrar-produto.html?id=${Number(produto.cdProduto)}">Editar</a>
                        <button type="button" class="inventory-delete" data-excluir-produto="${Number(produto.cdProduto)}">Excluir</button>
                    </div>
                </article>`).join('');
        } catch (error) {
            console.error('Erro ao carregar estoque:', error);
            mostrarMensagem(`${error.message} (loja ${lojaId || 'não vinculada'}; API ${API_URL})`, 'error');
        }
    };

    estoqueLista.addEventListener('click', async e => {
        const excluir = e.target.closest('[data-excluir-produto]');
        if (!excluir) return;
        const produtoId = Number(excluir.dataset.excluirProduto);
        const produto = produtos.get(produtoId);
        if (!produto) return;

        if (await confirmarAcao(`Excluir “${produto.noProduto}” do estoque?`, 'Excluir')) {
            try {
                await getJson(`${API_URL}/produtos/${produtoId}`, { method: 'DELETE' });
                await carregarEstoque();
                mostrarMensagem('Produto removido do estoque.', 'success');
            } catch (error) {
                console.error('Erro ao excluir produto:', error);
                mostrarMensagem(`${error.message} (API ${API_URL})`, 'error');
            }
        }
    });

    carregarEstoque();
}

/* pedidos recebidos pela loja */
const pedidosLista = $('#pedidosLista');
if (pedidosLista) {
    const sessao = getSessao();
    const mensagem = $('#pedidosMensagem');
    const lojaId = Number(sessao?.lojaId);
    const mostrarMensagem = (texto, tipo = '') => {
        mensagem.textContent = texto;
        mensagem.className = `store-message ${tipo}`.trim();
    };

    const carregarPedidos = async () => {
        if (sessao?.tipoUsuario !== 'DONO_LOJA' || !Number.isInteger(lojaId) || lojaId <= 0) {
            mostrarMensagem('Esta conta não está vinculada a uma loja. Saia e entre novamente como dono da loja.', 'error');
            return;
        }
        mostrarMensagem('Carregando pedidos...');
        pedidosLista.innerHTML = '';
        try {
            const pedidos = await getJson(`${API_URL}/lojas/${lojaId}/pedidos`);
            if (!Array.isArray(pedidos) || !pedidos.length) {
                mostrarMensagem('Nenhum pedido recebido ainda.');
                return;
            }
            mostrarMensagem(`${pedidos.length} pedido(s) recebido(s).`, 'success');
            pedidosLista.innerHTML = pedidos.map(pedido => {
                const itens = (pedido.produtos || []).map(item => `
                    <div class="it">
                        <span>${Number(item.qtProdutoRetirado)}x ${escapeHtml(item.produto?.noProduto || 'Produto')}</span>
                        <span>${fmt(Number(item.vlTotalProduto))}</span>
                    </div>`).join('');
                const subtotal = (pedido.produtos || []).reduce((soma, item) => soma + Number(item.vlTotalProduto || 0), 0);
                const endereco = [pedido.noEnderecoEntrega, pedido.noCidadeEntrega, pedido.sgUfEntrega].filter(Boolean).join(' · ');
                const data = pedido.dhVenda ? new Date(pedido.dhVenda).toLocaleString('pt-BR') : 'Data não informada';
                const cliente = pedido.cliente?.noCliente || 'Cliente';
                const telefone = pedido.cliente?.telefones?.[0]?.nrTelefone || '';
                const statusPedido = pedido.statusLojas?.[0]?.tpStatusPedido || 'PENDENTE';
                const statusPagamento = pedido.icPago
                    ? '<span class="tag t-ok">Pago</span>'
                    : STATUS_PEDIDO_ENCERRADO.has(statusPedido) ? '' : '<span class="tag t-tr">Aguardando pagamento</span>';
                const statusPedidoLabel = {
                    PENDENTE: 'Pendente', ENTREGUE: 'Entregue', RETIRADO: 'Retirado', NEGADO: 'Negado'
                }[statusPedido] || 'Pendente';
                const motivoNegado = pedido.statusLojas?.[0]?.dsMotivoNegado || '';
                const idPedido = Number(pedido.idVenda);
                return `<article class="ord order-card">
                    <div class="top">
                        <span><b>Pedido #${idPedido}</b><br><small>${escapeHtml(data)}</small></span>
                        ${statusPagamento}
                        <span class="tag order-state order-state-${statusPedido.toLowerCase()}" data-order-state>${statusPedidoLabel}</span>
                        <strong>${fmt(subtotal)}</strong>
                        <span aria-hidden="true">⌄</span>
                    </div>
                    ${itens}
                    <div class="more">
                        <b>Cliente:</b> ${escapeHtml(cliente)}${telefone ? ` · ${escapeHtml(telefone)}` : ''}<br>
                        <b>Entrega:</b> ${escapeHtml(endereco || 'A combinar')}<br>
                        <b>Pagamento:</b> ${escapeHtml(pedido.tpPagamento || 'A combinar')}
                        ${motivoNegado ? `<br><b>Motivo da negativa:</b> ${escapeHtml(motivoNegado)}` : ''}
                    </div>
                    <div class="order-actions" data-order-card="${idPedido}">
                        <label class="order-status-field">Andamento do pedido
                            <select data-status-pedido>
                                <option value="PENDENTE" ${statusPedido === 'PENDENTE' ? 'selected' : ''}>Pendente</option>
                                <option value="ENTREGUE" ${statusPedido === 'ENTREGUE' ? 'selected' : ''}>Entregue</option>
                                <option value="RETIRADO" ${statusPedido === 'RETIRADO' ? 'selected' : ''}>Retirado</option>
                                <option value="NEGADO" ${statusPedido === 'NEGADO' ? 'selected' : ''}>Negado</option>
                            </select>
                        </label>
                        <label class="order-reason-field" data-motivo-container ${statusPedido === 'NEGADO' ? '' : 'hidden'}>Motivo da negativa
                            <input type="text" data-motivo-negado maxlength="255" value="${escapeHtml(motivoNegado)}" placeholder="Ex.: cliente não respondeu">
                        </label>
                        <button class="btn-or" type="button" data-salvar-status="${idPedido}">Salvar andamento</button>
                        <span class="order-action-message" data-status-feedback role="status" aria-live="polite"></span>
                    </div>
                </article>`;
            }).join('');
        } catch (error) {
            console.error('Erro ao carregar pedidos da loja:', error);
            mostrarMensagem(`${error.message} (loja ${lojaId || 'não vinculada'}; API ${API_URL})`, 'error');
        }
    };

    pedidosLista.addEventListener('change', e => {
        const select = e.target.closest('[data-status-pedido]');
        if (!select) return;
        const card = select.closest('[data-order-card]');
        const campoMotivo = card?.querySelector('[data-motivo-container]');
        if (campoMotivo) campoMotivo.hidden = select.value !== 'NEGADO';
    });

    pedidosLista.addEventListener('click', async e => {
        const botao = e.target.closest('[data-salvar-status]');
        if (!botao) return;
        const card = botao.closest('[data-order-card]');
        const feedback = card?.querySelector('[data-status-feedback]');
        const tpStatusPedido = card?.querySelector('[data-status-pedido]')?.value;
        const dsMotivoNegado = card?.querySelector('[data-motivo-negado]')?.value.trim() || '';
        const idVenda = Number(botao.dataset.salvarStatus);
        if (!card || !Number.isInteger(idVenda)) return;
        if (tpStatusPedido === 'NEGADO' && !dsMotivoNegado) {
            feedback.textContent = 'Informe o motivo para negar o pedido.';
            feedback.className = 'order-action-message error';
            card.querySelector('[data-motivo-negado]')?.focus();
            return;
        }

        botao.disabled = true;
        botao.textContent = 'Salvando...';
        feedback.textContent = '';
        try {
            await getJson(`${API_URL}/pedidos/${idVenda}/status`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ idLoja: lojaId, tpStatusPedido, dsMotivoNegado })
            });
            await carregarPedidos();
            mostrarMensagem(`Andamento do pedido #${idVenda} atualizado.`, 'success');
        } catch (error) {
            console.error('Erro ao atualizar pedido:', error);
            feedback.textContent = error.message || 'Não foi possível salvar o andamento.';
            feedback.className = 'order-action-message error';
        } finally {
            botao.disabled = false;
            botao.textContent = 'Salvar andamento';
        }
    });

    $('#atualizarPedidos')?.addEventListener('click', carregarPedidos);
    carregarPedidos();
}


/* conta do cliente */
const accNome = $('#accNome');
if (accNome) {
    const sessao = getSessao();

    if (!sessao || !sessao.clienteId) {
        location.href = 'login.html';
    } else {
        const iniciais = (sessao.nome || 'Cliente').trim().split(/\s+/)
            .map(p => p[0]).slice(0, 2).join('').toUpperCase();
        $('#accAvatar').textContent = iniciais;
        $('#accNome').textContent = sessao.nome || 'Cliente';

        const secoes = ['dados', 'pedidos', 'enderecos', 'favoritos'];
        let carregarPedidosCliente = null;
        const mostrarSecao = nome => {
            $$('[data-sec]').forEach(s => { s.hidden = s.dataset.sec !== nome; });
            $$('.side a[data-target]').forEach(a => a.classList.toggle('on', a.dataset.target === nome));
            if (nome === 'pedidos') carregarPedidosCliente?.();
        };
        const alvo = (location.hash || '#dados').replace('#', '');
        mostrarSecao(secoes.includes(alvo) ? alvo : 'dados');
        $$('.side a[data-target]').forEach(a => a.addEventListener('click', e => {
            e.preventDefault();
            mostrarSecao(a.dataset.target);
            history.replaceState(null, '', '#' + a.dataset.target);
        }));
        window.addEventListener('hashchange', () => {
            const h = (location.hash || '#dados').replace('#', '');
            if (secoes.includes(h)) mostrarSecao(h);
        });

        const renderEnderecos = enderecos => {
            $('#accEnderecos').innerHTML = enderecos.length
                ? enderecos.map(e => {
                    const linha = [e.noEndereco, e.nrNumero].filter(Boolean).join(', ');
                    const cep = e.nrCep ? ` · CEP ${e.nrCep}` : '';
                    return `<div class="addr">${linha} - ${e.noCidade} - ${e.sgUf}${cep}</div>`;
                }).join('')
                : '<p>Nenhum endereço cadastrado ainda.</p>';
        };

        const preencherEndereco = enderecos => {
            const e = enderecos?.[0];
            if (!e) return;
            $('#accCep').value = e.nrCep || '';
            $('#accEndereco').value = e.noEndereco || '';
            $('#accNumero').value = e.nrNumero || '';
            $('#accCidade').value = e.noCidade || '';
            $('#accUf').value = e.sgUf || '';
        };

        ligarCep($('#accCep'), dados => {
            $('#accEndereco').value = dados.logradouro || '';
            $('#accCidade').value = dados.localidade || '';
            $('#accUf').value = dados.uf || '';
            $('#accNumero').focus();
        });

        const renderPedidos = lista => {
            $('#accPedidos').innerHTML = lista.length
                ? lista.map(p => {
                    const data = new Date(p.dhVenda).toLocaleDateString('pt-BR');
                    const statusLojasPedido = p.statusLojas || [];
                    const pedidoEncerrado = statusLojasPedido.length > 0 && statusLojasPedido.every(status =>
                        STATUS_PEDIDO_ENCERRADO.has(status.tpStatusPedido)
                    );
                    const status = p.icPago
                        ? '<span class="tag t-ok"><img src="img/icons/done.png" class="status-icon" alt=""> Pago</span>' : pedidoEncerrado ? '<span class="tag t-ok"><img src="img/icons/done.png" class="status-icon" alt=""> Encerrado</span>' : '<span class="tag t-tr"><img src="img/icons/exclamation.png" class="status-icon" alt=""> Pendente</span>';
                    const nomeStatus = {
                        PENDENTE: 'Pendente',
                        ENTREGUE: 'Entregue',
                        RETIRADO: 'Retirado',
                        NEGADO: 'Negado'
                    };
                    const iconesStatus = {
                        PENDENTE: 'img/icons/exclamation.png',
                        ENTREGUE: 'img/icons/done.png',
                        RETIRADO: 'img/icons/packaging.png',
                        NEGADO: 'img/icons/denied.png'
                    };
                    const statusLojas = (p.statusLojas || []).map(s => {
                        const nomeLoja = escapeHtml(s.loja?.noLoja || 'Loja');
                        const codigoStatus = STATUS_PEDIDO_ENCERRADO.has(s.tpStatusPedido)
                            ? s.tpStatusPedido
                            : 'PENDENTE';
                        return `<div class="deposito-status"><span class="deposito-nome">${nomeLoja}</span><img src="${iconesStatus[codigoStatus]}" class="status-icon" alt="${nomeStatus[codigoStatus]}"><span>${nomeStatus[codigoStatus]}</span></div>`;
                    }).join('');
                    const andamento = (p.statusLojas || []).map(s =>
                        `${escapeHtml(s.loja?.noLoja || 'Loja')}: ${nomeStatus[s.tpStatusPedido] || 'Pendente'}${s.dsMotivoNegado ? ` — ${escapeHtml(s.dsMotivoNegado)}` : ''}`
                    ).join('<br>');
                    const itens = (p.produtos || []).map(i =>
                        `<div class="it"><span>${i.produto?.noProduto || 'Produto'} x ${i.qtProdutoRetirado}</span><span>${fmt(i.vlTotalProduto)}</span></div>`
                    ).join('');
                    return `<div class="ord"><div class="top"><span>Pedido #${p.idVenda} - <small>${data}</small></span>${status}${statusLojas}<span>${fmt(p.vlTotalVenda)}</span><span>⌄</span></div><div class="more">${itens}${andamento ? `<b>Andamento:</b><br>${andamento}<br>` : ''}${p.tpPagamento ? 'Pagamento: ' + escapeHtml(p.tpPagamento) : 'Forma de pagamento não informada'}${p.noEnderecoEntrega ? ' · Entrega: ' + escapeHtml(p.noEnderecoEntrega) : ''}</div></div>`;
                }).join('')
                : '<p>Você ainda não fez nenhum pedido.</p>';
        };

        const renderFavoritos = favoritos => {
            const box = $('#accFavoritos');
            if (!favoritos.length) {
                box.innerHTML = '<p>Você ainda não tem produtos favoritos.</p>';
                return;
            }
            box.innerHTML = favoritos.map(f => {
                const p = f.produto;
                produtosCache.set(Number(p.cdProduto), p);
                return `<article class="pc">
                    <a class="img" href="produto.html?id=${p.cdProduto}">${imagemProdutoHtml(p)}</a>
                    <div class="pc-top"><h3>${p.noProduto}</h3><button class="fav on" data-unfav="${p.cdProduto}" aria-label="Remover dos favoritos">♥</button></div>
                    <small class="loja">${p.loja?.noLoja || ''}</small>
                    <div class="pr">${fmt(Number(p.vlProdutoUnitario))}</div>
                    <button class="btn-or" data-add="${p.cdProduto}">Adicionar ao carrinho</button>
                </article>`;
            }).join('');
        };

        let pedidosCarregando = false;
        carregarPedidosCliente = async () => {
            if (pedidosCarregando) return;
            pedidosCarregando = true;
            const botaoAtualizar = $('#atualizarPedidosCliente');
            if (botaoAtualizar) {
                botaoAtualizar.disabled = true;
                botaoAtualizar.textContent = 'Atualizando...';
            }
            try {
                const pedidos = await getJson(`${API_URL}/clientes/${sessao.clienteId}/pedidos`, { cache: 'no-store' });
                renderPedidos(Array.isArray(pedidos) ? pedidos : []);
            } catch (error) {
                console.error('Erro ao atualizar pedidos do cliente:', error);
                $('#accPedidos').innerHTML = '<p>Não foi possível atualizar seus pedidos. Tente novamente.</p>';
            } finally {
                pedidosCarregando = false;
                if (botaoAtualizar) {
                    botaoAtualizar.disabled = false;
                    botaoAtualizar.textContent = 'Atualizar pedidos';
                }
            }
        };

        $('#atualizarPedidosCliente')?.addEventListener('click', carregarPedidosCliente);
        const atualizarPedidosQuandoVisivel = () => {
            if (document.visibilityState === 'visible' && !$('#sec-pedidos')?.hidden) {
                carregarPedidosCliente();
            }
        };
        window.addEventListener('focus', atualizarPedidosQuandoVisivel);
        document.addEventListener('visibilitychange', atualizarPedidosQuandoVisivel);
        window.setInterval(atualizarPedidosQuandoVisivel, 15000);

        const carregarConta = async () => {
            try {
                const [cliente, favoritos] = await Promise.all([
                    getJson(`${API_URL}/clientes/${sessao.clienteId}`).catch(() => null),
                    getJson(`${API_URL}/clientes/${sessao.clienteId}/favoritos`).catch(() => [])
                ]);

                if (cliente) {
                    $('#accNome').textContent = cliente.noCliente || sessao.nome || 'Cliente';
                    const tel = cliente.telefones?.[0]?.nrTelefone;
                    $('#accNomeCompleto').value = cliente.noCliente || '';
                    $('#accEmailConta').value = cliente.usuario?.noEmail || sessao.email || '';
                    $('#accCpf').value = cliente.nrCpf || '';
                    $('#accTelefoneInput').value = tel || '';
                    renderEnderecos(cliente.enderecos || []);
                    preencherEndereco(cliente.enderecos);
                } else {
                    $('#accEnderecos').innerHTML = '<p>Nenhum endereço cadastrado ainda.</p>';
                }

                renderFavoritos(favoritos || []);
                await carregarPedidosCliente();
            } catch (err) {
                console.error('Erro ao carregar a conta:', err);
                $('#accPedidos').innerHTML = '<p>Não foi possível carregar seus pedidos.</p>';
                $('#accEnderecos').innerHTML = '<p>Não foi possível carregar seus endereços.</p>';
                $('#accFavoritos').innerHTML = '<p>Não foi possível carregar seus favoritos.</p>';
            }
        };

        $('#accDadosForm')?.addEventListener('submit', async e => {
            e.preventDefault();
            const form = e.currentTarget;
            if (!form.reportValidity()) return;

            const btn = $('#salvarDados');
            const feedback = $('#dadosMensagem');
            const body = {
                nome: $('#accNomeCompleto').value.trim(),
                email: $('#accEmailConta').value.trim(),
                cpf: $('#accCpf').value.replace(/\D/g, ''),
                telefone: $('#accTelefoneInput').value.trim(),
            };
            if (body.cpf.length !== 11) {
                feedback.textContent = 'O CPF deve conter 11 números.';
                feedback.className = 'store-message error';
                $('#accCpf').focus();
                return;
            }

            btn.disabled = true;
            btn.textContent = 'Salvando...';
            feedback.textContent = '';
            feedback.className = 'store-message';
            try {
                const resultado = await getJson(`${API_URL}/clientes/${sessao.clienteId}/dados`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                });
                const cliente = resultado.cliente;
                sessao.nome = cliente?.noCliente || body.nome;
                sessao.email = cliente?.usuario?.noEmail || body.email;
                localStorage.setItem('usuarioLogado', JSON.stringify(sessao));
                $('#accNome').textContent = sessao.nome;
                $('#accEmailConta').value = sessao.email;
                const iniciais = sessao.nome.trim().split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase();
                $('#accAvatar').textContent = iniciais || '--';
                feedback.textContent = resultado.message || 'Dados atualizados com sucesso!';
                feedback.className = 'store-message success';
            } catch (error) {
                feedback.textContent = error.message || 'Não foi possível salvar seus dados.';
                feedback.className = 'store-message error';
            } finally {
                btn.disabled = false;
                btn.textContent = 'Salvar dados';
            }
        });

        $('#salvarEndereco')?.addEventListener('click', async e => {
            e.preventDefault();
            const body = {
                noEndereco: $('#accEndereco').value.trim(),
                nrNumero: $('#accNumero').value.trim(),
                nrCep: $('#accCep').value.replace(/\D/g, ''),
                noCidade: $('#accCidade').value.trim(),
                sgUf: $('#accUf').value.trim().toUpperCase()
            };
            if (!body.noEndereco || !body.noCidade || body.sgUf.length !== 2) {
                return mostrarAviso('Preencha endereço, cidade e UF.', 'warning');
            }

            const btn = $('#salvarEndereco');
            btn.disabled = true;
            btn.textContent = 'Salvando...';
            try {
                await getJson(`${API_URL}/clientes/${sessao.clienteId}/endereco`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });
                await carregarConta();
                btn.textContent = 'Salvo ✓';
            } catch (err) {
                mostrarAviso(err.message, 'error');
                btn.textContent = 'Salvar endereço';
            } finally {
                setTimeout(() => {
                    btn.disabled = false;
                    btn.textContent = 'Salvar endereço';
                }, 1400);
            }
        });

        carregarConta();
    }
}

document.addEventListener('click', e => {
    const out = e.target.closest('[data-logout]');
    if (out) {
        e.preventDefault();
        localStorage.removeItem('usuarioLogado');
        location.href = 'login.html';
    }
});

/* perfil do depósito (dono da loja) */
const salvarPerfil = $('#salvarPerfil');
if (salvarPerfil) {
    let sessao = null;
    try {
        sessao = JSON.parse(localStorage.getItem('usuarioLogado') || 'null');
    } catch {
        sessao = null;
    }

    if (!sessao || sessao.tipoUsuario !== 'DONO_LOJA' || !sessao.lojaId) {
        location.href = 'login.html';
    } else {
        const val = id => $(id).value.trim();
        const logoInput = $('#lojaLogoArquivo');
        const logoButton = $('#lojaLogoSelecionar');
        const logoPreview = $('#lojaLogoPreview');
        const logoPreviewImage = $('#lojaLogoImagem');
        const logoMensagem = $('#lojaLogoMensagem');

        const mostrarLogo = caminho => {
            if (!caminho) {
                logoPreview.hidden = true;
                logoPreviewImage.removeAttribute('src');
                return;
            }
            logoPreviewImage.src = caminho;
            logoPreview.hidden = false;
        };

        const preencher = loja => {
            const end = loja.enderecos?.[0] || {};
            $('#lojaNome').value = loja.noLoja || '';
            $('#lojaEmail').value = loja.usuario?.noEmail || sessao.email || '';
            $('#lojaTelefone').value = loja.telefones?.[0]?.nrTelefone || '';
            $('#lojaCep').value = end.nrCep || '';
            $('#lojaEndereco').value = end.noEndereco || '';
            $('#lojaNumero').value = end.nrNumero || '';
            $('#lojaCidade').value = end.noCidade || '';
            $('#lojaUf').value = end.sgUf || '';
            $('#lojaAbre').value = loja.hrAbertura || '';
            $('#lojaFecha').value = loja.hrFechamento || '';
            $('#lojaAbreFeriados').value = String(Boolean(loja.icAbreFeriados));
            const diasAbertos = Array.isArray(loja.diasFuncionamento) ? loja.diasFuncionamento : [];
            $$('input[name="dias[]"]').forEach(input => { input.checked = diasAbertos.includes(input.value); });
            mostrarLogo(loja.dsLogo ? imagemUrl(loja.dsLogo) : null);
        };

        fetch(`${API_URL}/lojas/${sessao.lojaId}`)
            .then(res => res.ok ? res.json() : Promise.reject(new Error('Não foi possível carregar os dados da loja.')))
            .then(preencher)
            .catch(err => {
                console.error(err);
                mostrarAviso(err.message, 'error');
            });

        logoButton.addEventListener('click', () => logoInput.click());
        logoInput.addEventListener('change', async () => {
            const arquivo = logoInput.files?.[0];
            if (!arquivo) return;

            logoButton.disabled = true;
            logoButton.textContent = 'Enviando...';
            logoMensagem.textContent = '';
            logoMensagem.className = 'store-message';
            try {
                const dataUrl = await comprimirImagem(arquivo);
                const resultado = await getJson(`${API_URL}/lojas/${sessao.lojaId}/logo`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ dataUrl }),
                });
                mostrarLogo(imagemUrl(resultado.dsLogo));
                logoMensagem.textContent = resultado.message || 'Logotipo atualizado com sucesso!';
                logoMensagem.className = 'store-message success';
            } catch (error) {
                console.error('Erro ao enviar logotipo:', error);
                logoMensagem.textContent = error.message || 'Não foi possível enviar o logotipo.';
                logoMensagem.className = 'store-message error';
            } finally {
                logoButton.disabled = false;
                logoButton.textContent = '🖼 Inserir imagem';
                logoInput.value = '';
            }
        });

        const cep = $('#lojaCep');
        let ultimoCep = '';

        const buscarCep = async () => {
            const digits = cep.value.replace(/\D/g, '');
            if (digits.length !== 8 || digits === ultimoCep) return;
            ultimoCep = digits;
            try {
                const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
                const dados = await res.json();
                if (dados.erro) {
                    ultimoCep = '';
                    return;
                }
                $('#lojaEndereco').value = dados.logradouro || '';
                $('#lojaCidade').value = dados.localidade || '';
                $('#lojaUf').value = dados.uf || '';
                $('#lojaNumero').focus();
            } catch (err) {
                console.error('Erro ao buscar CEP:', err);
                ultimoCep = '';
            }
        };

        cep.addEventListener('input', () => {
            let v = cep.value.replace(/\D/g, '').slice(0, 8);
            if (v.length > 5) v = v.slice(0, 5) + '-' + v.slice(5);
            cep.value = v;
            if (v.replace(/\D/g, '').length === 8) buscarCep();
        });
        cep.addEventListener('blur', buscarCep);

        salvarPerfil.addEventListener('click', async e => {
            e.preventDefault();
            salvarPerfil.disabled = true;
            salvarPerfil.textContent = 'Salvando...';
            try {
                const body = {
                    noLoja: val('#lojaNome'),
                    email: val('#lojaEmail'),
                    nrTelefone: val('#lojaTelefone'),
                    nrCep: val('#lojaCep'),
                    noEndereco: val('#lojaEndereco'),
                    nrNumero: val('#lojaNumero'),
                    noCidade: val('#lojaCidade'),
                    sgUf: val('#lojaUf').toUpperCase(),
                    hrAbertura: val('#lojaAbre'),
                    hrFechamento: val('#lojaFecha'),
                    diasFuncionamento: $$('input[name="dias[]"]:checked').map(input => input.value),
                    icAbreFeriados: $('#lojaAbreFeriados').value === 'true'
                };

                const res = await fetch(`${API_URL}/lojas/${sessao.lojaId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });
                const result = await lerResposta(res);
                if (!res.ok) throw new Error(result.error || 'Erro ao salvar os dados.');

                localStorage.setItem('usuarioLogado', JSON.stringify({ ...sessao, nome: body.noLoja, email: body.email }));

                salvarPerfil.textContent = 'Salvo ✓';
                setTimeout(() => {
                    salvarPerfil.textContent = 'Salvar';
                    salvarPerfil.disabled = false;
                }, 1400);
            } catch (err) {
                mostrarAviso(err.message, 'error');
                salvarPerfil.textContent = 'Salvar';
                salvarPerfil.disabled = false;
            }
        });
    }
}

