import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface LoadedLogo {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Carrega a logo da loja via endpoint same-origin (/api/settings/logo/image)
 * convertendo em PNG via canvas para incorporação sem distorção no jsPDF.
 */
async function loadStoreLogoForPdf(): Promise<LoadedLogo | null> {
  try {
    const res = await fetch('/api/settings/logo/image', { cache: 'no-cache' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Falha ao decodificar logo'));
        el.src = objectUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width || 300;
      canvas.height = img.naturalHeight || img.height || 300;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');
      return { dataUrl, width: canvas.width, height: canvas.height };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch (err) {
    console.warn('[Manual PDF] Aviso ao carregar logo:', err);
    return null;
  }
}

interface ManualStep {
  title: string;
  description: string;
}

interface ManualFieldRow {
  field: string;
  required: string;
  guidance: string;
}

interface ManualTip {
  title: string;
  text: string;
}

interface ManualPdfConfig {
  fileName: string;
  badgeText: string;
  title: string;
  subtitle: string;
  accentRgb: [number, number, number];
  steps: ManualStep[];
  fields: ManualFieldRow[];
  tips: ManualTip[];
}

function drawBrandedHeader(
  doc: jsPDF,
  logo: LoadedLogo | null,
  config: ManualPdfConfig
): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Top dark green brand banner
  doc.setFillColor(20, 62, 42); // Bagô deep green
  doc.rect(0, 0, pageWidth, 40, 'F');

  // Accent stripe along bottom of header
  doc.setFillColor(245, 158, 11); // Brand amber/yellow
  doc.rect(0, 40, pageWidth, 2.2, 'F');

  // Logo container on the left
  const logoBoxX = 14;
  const logoBoxY = 6;
  const logoBoxW = 28;
  const logoBoxH = 28;

  doc.setFillColor(255, 255, 255);
  doc.roundedRect(logoBoxX, logoBoxY, logoBoxW, logoBoxH, 4, 4, 'F');

  if (logo) {
    const pad = 2;
    const maxW = logoBoxW - pad * 2;
    const maxH = logoBoxH - pad * 2;
    const ratio = Math.min(maxW / logo.width, maxH / logo.height);
    const drawW = logo.width * ratio;
    const drawH = logo.height * ratio;
    const drawX = logoBoxX + (logoBoxW - drawW) / 2;
    const drawY = logoBoxY + (logoBoxH - drawH) / 2;
    doc.addImage(logo.dataUrl, 'PNG', drawX, drawY, drawW, drawH);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(20, 62, 42);
    doc.text('BAGÔ', logoBoxX + logoBoxW / 2, logoBoxY + 16.5, { align: 'center' });
  }

  // Category badge pill
  const textStartX = 48;
  doc.setFillColor(245, 158, 11);
  doc.roundedRect(textStartX, 7.5, 58, 5.5, 1.8, 1.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(20, 24, 31);
  doc.text(config.badgeText.toUpperCase(), textStartX + 3, 11.4);

  // Main Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  const titleLines = doc.splitTextToSize(config.title, pageWidth - textStartX - 14);
  doc.text(titleLines, textStartX, 20.5);

  // Subtitle
  const subY = 20.5 + titleLines.length * 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(219, 234, 224);
  const subLines = doc.splitTextToSize(config.subtitle, pageWidth - textStartX - 14);
  doc.text(subLines, textStartX, Math.min(subY, 34));

  return 50;
}

function drawFooters(doc: jsPDF, docTitle: string) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const dateStr = new Date().toLocaleDateString('pt-BR');

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Bagô Sanduíches e Saladas • ${docTitle} • Gerado em ${dateStr}`, 14, pageHeight - 8);
    doc.setFont('helvetica', 'bold');
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }
}

async function buildAndSaveManualPdf(config: ManualPdfConfig): Promise<void> {
  const logo = await loadStoreLogoForPdf();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  let y = drawBrandedHeader(doc, logo, config);

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 20) {
      doc.addPage();
      y = 18;
    }
  };

  // SECTION 1: Passo a Passo
  doc.setFillColor(...config.accentRgb);
  doc.rect(marginX, y - 4, 2.8, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Passo a Passo para Cadastrar', marginX + 5.5, y + 0.8);
  y += 8;

  config.steps.forEach((step, index) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const descLines = doc.splitTextToSize(step.description, contentWidth - 16);
    const cardHeight = Math.max(15, 9 + descLines.length * 4.3);

    ensureSpace(cardHeight + 3);

    // Card background
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, y, contentWidth, cardHeight, 2.5, 2.5, 'FD');

    // Number circle
    const circleX = marginX + 6.5;
    const circleY = y + 6.8;
    doc.setFillColor(...config.accentRgb);
    doc.circle(circleX, circleY, 3.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(String(index + 1), circleX, circleY + 1.1, { align: 'center' });

    // Step title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(15, 23, 42);
    doc.text(step.title, marginX + 13, y + 6.5);

    // Step description
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(71, 85, 105);
    doc.text(descLines, marginX + 13, y + 11.4);

    y += cardHeight + 3;
  });

  // SECTION 2: Tabela de Referência de Campos
  y += 4;
  ensureSpace(35);
  doc.setFillColor(...config.accentRgb);
  doc.rect(marginX, y - 4, 2.8, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Guia Rápido dos Campos do Formulário', marginX + 5.5, y + 0.8);
  y += 5;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX, bottom: 20 },
    head: [['Campo', 'Obrigatório?', 'Como Preencher / Exemplo']],
    body: config.fields.map(f => [f.field, f.required, f.guidance]),
    headStyles: {
      fillColor: [20, 62, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 3
    },
    bodyStyles: {
      fontSize: 8.3,
      textColor: [30, 41, 59],
      cellPadding: 2.8,
      valign: 'middle'
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 42 },
      1: { cellWidth: 24, halign: 'center' },
      2: { cellWidth: 'auto' }
    }
  });

  y = ((doc as any).lastAutoTable?.finalY || y + 30) + 10;

  // SECTION 3: Dicas Importantes
  ensureSpace(35);
  doc.setFillColor(245, 158, 11);
  doc.rect(marginX, y - 4, 2.8, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('3. Dicas Importantes e Boas Práticas', marginX + 5.5, y + 0.8);
  y += 7;

  config.tips.forEach((tip) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.7);
    const tipLines = doc.splitTextToSize(tip.text, contentWidth - 10);
    const tipHeight = 8.5 + tipLines.length * 4.2;

    ensureSpace(tipHeight + 3);

    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(252, 211, 77);
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, y, contentWidth, tipHeight, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(146, 64, 14);
    doc.text(`• ${tip.title}`, marginX + 4, y + 5.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(120, 53, 15);
    doc.text(tipLines, marginX + 6.5, y + 10.2);

    y += tipHeight + 3;
  });

  drawFooters(doc, config.title);
  doc.save(config.fileName);
}

/**
 * Gera o PDF tutorial de como inserir um produto no Controle de Estoque (com Logo Marca).
 */
export async function generateStockManualPdf(): Promise<void> {
  await buildAndSaveManualPdf({
    fileName: 'Manual_Controle_de_Estoque_Bago.pdf',
    badgeText: 'Manual de Operação',
    title: 'Como Inserir um Produto no Controle de Estoque',
    subtitle: 'Guia passo a passo para cadastrar insumos, bebidas, sucos, adicionais e itens da cozinha.',
    accentRgb: [22, 101, 52],
    steps: [
      {
        title: 'Acesse a aba Controle de Estoque',
        description: 'No painel de Gerência (Admin), clique na aba "Controle de Estoque" no menu superior.'
      },
      {
        title: 'Clique em "+ Novo Insumo"',
        description: 'No canto superior direito da barra de ferramentas, clique no botão verde "+ Novo Insumo" para abrir a janela de cadastro.'
      },
      {
        title: 'Informe Nome, Categoria e Unidade de Medida',
        description: 'Digite o Nome do Item (ex: Coca-Cola 350ml, Bacon, Carne de Sol). Escolha a Categoria correta (Pão, Saladas, Bebidas, Sucos, Vitaminas, Smoothies, Proteínas, Queijos, Molhos, Adicionais ou Estoque da Cozinha) e informe a Unidade (porções, un, lata, fatias, kg).'
      },
      {
        title: 'Defina a Subcategoria (Opcional)',
        description: 'Agrupe itens semelhantes digitando ou selecionando uma subcategoria (ex: Refrigerante, Suco 500ml, Sobremesa, Insumo). Isso organiza a vitrine e os filtros do PDV.'
      },
      {
        title: 'Adicione a Foto do Produto (Computador ou URL)',
        description: 'Você tem três opções: clicar no botão verde "Enviar do Computador" para escolher uma imagem (JPG, PNG, WEBP ou GIF) direto do seu PC, colar um Link de Imagem (URL), ou clicar em uma das "Fotos Sugeridas para esta Categoria".'
      },
      {
        title: 'Preencha Estoque, Estoque Mínimo e Preço',
        description: 'Informe a Quantidade atual em Estoque, o Estoque Mínimo (para o sistema alertar quando estiver acabando) e o Preço Extra / Venda (R$). Para itens da categoria "Estoque da Cozinha (Uso Interno)", informe o Preço de Compra (R$).'
      },
      {
        title: 'Configure Controle de Estoque e Visibilidade',
        description: 'Em "Controlar Estoque?", marque "Sim" para bloquear vendas quando zerar ou "Não" para liberar vendas mesmo com estoque zerado. Marque também se o item deve aparecer na Página Inicial (cardápio do cliente).'
      },
      {
        title: 'Salve no Banco de Dados',
        description: 'Revise os dados e clique em "Salvar Item". O produto ficará disponível imediatamente no Estoque, no PDV e (se habilitado) no cardápio online.'
      }
    ],
    fields: [
      { field: 'Nome do Item *', required: 'Sim', guidance: 'Nome claro do insumo ou bebida. Ex: "Suco de Laranja 500ml", "Bacon Crocante".' },
      { field: 'Categoria *', required: 'Sim', guidance: 'Define onde o item aparece (Bebidas, Sucos, Proteínas, Molhos, Estoque da Cozinha, etc.).' },
      { field: 'Unidade de Medida', required: 'Opcional', guidance: 'Forma de contagem do item. Ex: "porções", "un", "lata", "copo", "kg".' },
      { field: 'Subcategoria', required: 'Opcional', guidance: 'Subgrupo exibido no cardápio e nos filtros. Ex: "Refrigerante", "Sobremesa".' },
      { field: 'Foto (PC ou URL)', required: 'Opcional', guidance: 'Use "Enviar do Computador" (salva no banco automaticamente) ou cole uma URL válida.' },
      { field: 'Qtd em Estoque', required: 'Sim', guidance: 'Quantidade física disponível no momento. Ex: 50.' },
      { field: 'Estoque Mínimo', required: 'Sim', guidance: 'Limite de alerta. Quando o saldo ficar abaixo disso, o sistema sinaliza reposição. Ex: 10.' },
      { field: 'Preço Extra / Compra', required: 'Sim', guidance: 'Valor cobrado ao cliente (em R$) ou custo de compra para itens de uso interno da cozinha.' },
      { field: 'Controlar Estoque?', required: 'Sim', guidance: 'Sim = impede venda sem saldo; Não = permite vender normalmente sem bloqueio.' },
      { field: 'Mostrar na Home', required: 'Sim', guidance: 'Ative para exibir bebidas, sucos e sobremesas diretamente na página inicial do cliente.' }
    ],
    tips: [
      {
        title: 'Troca rápida de foto na tabela',
        text: 'Você não precisa abrir o formulário completo apenas para mudar a foto: basta clicar diretamente sobre a miniatura da imagem do item na lista do Controle de Estoque e escolher "Enviar do Computador" ou colar a nova URL.'
      },
      {
        title: 'Entradas em lote com Nota Fiscal',
        text: 'Quando receber mercadorias de fornecedores, utilize o botão "Lançar Nota Fiscal" no topo da tela para dar entrada em vários produtos de uma só vez e manter o histórico financeiro organizado.'
      },
      {
        title: 'Uso Interno vs. Cardápio',
        text: 'Itens cadastrados na categoria "Estoque da Cozinha (Uso Interno)" ficam separados na aba da cozinha e nunca aparecem para o cliente no cardápio online.'
      }
    ]
  });
}

/**
 * Gera o PDF tutorial de como inserir um produto em Produtos Prontos (com Logo Marca).
 */
export async function generateReadyProductsManualPdf(): Promise<void> {
  await buildAndSaveManualPdf({
    fileName: 'Manual_Produtos_Prontos_Bago.pdf',
    badgeText: 'Manual do Cardápio',
    title: 'Como Inserir um Produto em Produtos Prontos',
    subtitle: 'Guia passo a passo para cadastrar lanches, saladas, combos, promoções e destaques do cardápio.',
    accentRgb: [22, 101, 52],
    steps: [
      {
        title: 'Acesse a aba Produtos Prontos',
        description: 'No painel de Gerência (Admin), clique na aba "Produtos Prontos" no menu superior.'
      },
      {
        title: 'Clique em "+ Novo Produto Pronto"',
        description: 'No canto superior direito, clique no botão verde "+ Novo Produto Pronto" para abrir o formulário de cadastro.'
      },
      {
        title: 'Preencha Nome, Preço (R$) e Descrição',
        description: 'Informe o Nome do Produto (ex: Bagô de Carne de Sol c/ Cream Cheese), o Preço de venda em reais (ex: 34.90) e uma Descrição atrativa detalhando pão, recheio e molhos.'
      },
      {
        title: 'Adicione a Imagem do Produto (Computador ou URL)',
        description: 'No bloco "Imagem do Produto (Computador ou URL)", clique em "Enviar do Computador" para subir uma imagem (JPG, PNG, WEBP ou GIF) direto do seu PC ou cole o Link da Imagem (URL). Confira o resultado na pré-visualização.'
      },
      {
        title: 'Escolha a Categoria e a Subcategoria',
        description: 'Selecione a Categoria (Lanche/Sanduíche/Combo, Salada Fresh, Adicional, Bebida, Cookie ou clique em "Criar Nova Categoria"). Se desejar, informe uma Subcategoria (ex: Combos, Artesanal).'
      },
      {
        title: 'Escolha "Onde deve aparecer na Página Inicial"',
        description: 'Marque a vitrine desejada: "Em Destaque" (topo), "Promoção" (exibe exclusivamente na janela de Promoções com botão direto para sacola, sem duplicar no cardápio abaixo), "Destaque" (vitrine de combos) ou "Nosso Cardápio" (listagem geral). Para promoções, preencha também "Preço sem Desconto / De (R$)" e o "Selo / Badge".'
      },
      {
        title: 'Configure Combo ou Receita / Composição (Se aplicável)',
        description: 'Se for um Combo com bebidas/acompanhamentos, marque "Ativar Modo Combo" e adicione os itens inclusos. Para lanches e saladas prontos, selecione a composição padrão (pão, proteína, queijo, vegetais e molhos) ou vincule ao item de estoque.'
      },
      {
        title: 'Salve e Publique no Cardápio',
        description: 'Clique em "Salvar Produto". O novo produto pronto será gravado no banco de dados e atualizado em tempo real no Cardápio Online e no PDV.'
      }
    ],
    fields: [
      { field: 'Nome do Produto *', required: 'Sim', guidance: 'Título exibido no cardápio e no cupom. Ex: "Combo Bagô Frango + Coca-Cola".' },
      { field: 'Preço (R$) *', required: 'Sim', guidance: 'Preço final cobrado do cliente. Ex: 29.90.' },
      { field: 'Descrição *', required: 'Sim', guidance: 'Resumo dos ingredientes e diferenciais do produto exibido ao cliente.' },
      { field: 'Imagem (PC ou URL)', required: 'Recomendado', guidance: 'Clique em "Enviar do Computador" ou cole uma URL. Imagens nítidas aumentam a conversão.' },
      { field: 'Categoria / Subcat.', required: 'Sim', guidance: 'Organiza o produto nas abas do cardápio e do PDV (Lanches, Saladas, Combos, etc.).' },
      { field: 'Janela Promoção', required: 'Opcional', guidance: 'Quando marcada, exibe o item somente na janela de Promoção no topo da página inicial.' },
      { field: 'Preço De (R$) / Selo', required: 'Opcional', guidance: 'Mostra o preço antigo riscado, calcula o % de desconto e exibe selo (ex: PROMOÇÃO).' },
      { field: 'Ativar Modo Combo', required: 'Opcional', guidance: 'Permite montar combos com bebidas/sucos fixos e envio direto para a sacola.' },
      { field: 'Composição / Receita', required: 'Opcional', guidance: 'Define pão, proteína, queijo e saladas padrão para baixa correta e produção na cozinha.' },
      { field: 'Exibir na Home', required: 'Sim', guidance: 'Controla se o item fica visível para os clientes no site ou apenas no PDV interno.' }
    ],
    tips: [
      {
        title: 'Como funciona a janela Promoção na Página Inicial',
        text: 'Produtos marcados com a opção "Promoção" aparecem exclusivamente na janela destacada de Promoções no topo da página inicial com ação rápida de "Adicionar na sacola", mantendo o cardápio abaixo limpo e sem itens repetidos.'
      },
      {
        title: 'Alteração rápida de foto sem editar o produto todo',
        text: 'Na listagem de Produtos Prontos, basta clicar sobre a foto do produto (ícone da câmera) para abrir a janela rápida e enviar uma nova foto do computador, colar uma URL ou escolher da galeria.'
      },
      {
        title: 'Ordem de exibição no cardápio',
        text: 'Use os controles de ordenação na listagem de Produtos Prontos para colocar seus lanches campeões de venda no topo do cardápio.'
      }
    ]
  });
}
