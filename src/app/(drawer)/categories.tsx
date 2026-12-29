import { SavedNamesScreen } from '@/components/saved-names-screen';
import {
  addCategory,
  countPurchasesInCategories,
  deleteCategories,
  listCategories,
  renameCategory,
} from '@/db';
import { pluralize } from '@/lib/format';

// Same limit as the category field of a purchase.
const MAX_CATEGORY_LENGTH = 60;

const TEXTS = {
  inputLabel: 'Nome da categoria',
  duplicateTitle: 'Categoria já cadastrada',
  emptyTitle: 'Nenhuma categoria cadastrada',
  emptyHint: 'As categorias cadastradas aqui são sugeridas ao digitar a categoria das compras.',
  pageSizeLabel: 'Categorias por página',
  editTitle: 'Editar categoria',
  renameHint: 'As compras desta categoria passam a usar o novo nome.',
  singular: 'categoria',
  plural: 'categorias',
};

export default function CategoriesScreen() {
  return (
    <SavedNamesScreen
      list={listCategories}
      add={addCategory}
      rename={renameCategory}
      remove={deleteCategories}
      deleteMessage={async (db, categories) => {
        const leaves = categories.length === 1 ? 'Ela sai' : 'Elas saem';
        const count = await countPurchasesInCategories(db, categories);
        return count === 0
          ? `${leaves} da lista de categorias.`
          : `${leaves} da lista de categorias e de ${pluralize(count, 'compra', 'compras')}, que ${count === 1 ? 'fica' : 'ficam'} sem categoria.`;
      }}
      maxLength={MAX_CATEGORY_LENGTH}
      texts={TEXTS}
    />
  );
}
