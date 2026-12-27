/* Seção 12 do SDD: toda mensagem diz a causa. editar = vale a pena rever o endereço. */
var Erros = {
  lista: function (e) {
    'use strict';
    switch (e.codigo) {
      case 'rede': return { id: 'E01', titulo: 'Não deu para acessar a lista', texto: 'Confira se a TV está com internet e se o endereço está certo.', editar: true };
      case 'demora': return { id: 'E02', titulo: 'O servidor da lista não respondeu', texto: 'Ele pode estar fora do ar. Tente de novo em alguns minutos.', editar: true };
      case 'http': return { id: 'E03', titulo: 'O servidor recusou o endereço', texto: 'Código ' + e.http + '. Confira usuário, senha ou validade.', editar: true };
      case 'nao-lista': return { id: 'E04', titulo: 'Isso não é uma lista de canais', texto: 'O endereço abriu, mas o conteúdo não é uma lista M3U.', editar: true };
      case 'vazia': return { id: 'E05', titulo: 'A lista está vazia', texto: 'Não há canais, filmes nem séries nela.', editar: true };
      case 'metade': return { id: 'E02', titulo: 'A conexão caiu no meio da lista', texto: 'Nada foi trocado. Tente de novo.' };
      case 'encolheu': return { id: 'E07', titulo: 'A lista nova está muito menor', texto: 'Antes havia ' + Texto.mil(e.antes) + ' canais, agora vieram ' + Texto.mil(e.depois) + '. Pode ser falha do servidor.' };
      case 'vencida': return { id: 'E14', titulo: 'Sua lista venceu' + (e.vence ? ' em ' + Texto.data(e.vence) : ''), texto: 'Fale com o seu provedor.', editar: true };
      default: return { id: 'E00', titulo: 'Algo deu errado ao ler a lista', texto: 'Detalhe: ' + (e.codigo || 'desconhecido') + '.', editar: true };
    }
  },
  video: {
    conexao: ['E10', 'Fora do ar ou bloqueado pelo servidor.'],
    formato: ['E11', 'A TV não toca o formato deste vídeo.'],
    limite: ['E12', 'O servidor recusou. A lista pode estar em uso em outro aparelho.'],
    recurso: ['E13', 'Este canal exige um recurso que a TV não oferece a apps.'],
    vencida: ['E14', 'Sua lista venceu. Fale com o seu provedor.'],
    rede: ['E01', 'A TV está sem internet.']
  }
};
if (typeof module !== 'undefined') module.exports = { Erros: Erros };
