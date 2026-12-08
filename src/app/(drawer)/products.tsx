import { SavedNamesScreen } from '@/components/saved-names-screen';
import { addProduct, deleteProducts, listProducts, renameProduct } from '@/db';

// Same limit as the description field of an item.
const MAX_PRODUCT_LENGTH = 80;

const TEXTS = {
  inputLabel: 'Nome do produto',
  duplicateTitle: 'Produto já cadastrado',
  emptyTitle: 'Nenhum produto cadastrado',
  emptyHint: 'Os produtos cadastrados aqui são sugeridos ao digitar a descrição dos itens.',
  pageSizeLabel: 'Produtos por página',
  editTitle: 'Editar produto',
  renameHint: 'Os itens das compras com este produto passam a usar o novo nome.',
  singular: 'produto',
  plural: 'produtos',
};

export default function ProductsScreen() {
  return (
    <SavedNamesScreen
      list={listProducts}
      add={addProduct}
      rename={renameProduct}
      remove={deleteProducts}
      deleteMessage={async (_db, products) =>
        `${products.length === 1 ? 'Ele sai' : 'Eles saem'} da lista de produtos. Os itens das compras mantêm a descrição.`
      }
      maxLength={MAX_PRODUCT_LENGTH}
      texts={TEXTS}
    />
  );
}
