import { SavedNamesScreen } from '@/components/saved-names-screen';
import { addPlace, countPurchasesAtPlaces, deletePlaces, listPlaces, renamePlace } from '@/db';
import { pluralize } from '@/lib/format';

// Same limit as the place field of a purchase.
const MAX_PLACE_LENGTH = 60;

const TEXTS = {
  inputLabel: 'Nome do local',
  duplicateTitle: 'Local já cadastrado',
  emptyTitle: 'Nenhum local cadastrado',
  emptyHint: 'Os locais cadastrados aqui são sugeridos ao digitar o local das compras.',
  pageSizeLabel: 'Locais por página',
  editTitle: 'Editar local',
  renameHint: 'As compras feitas neste local passam a usar o novo nome.',
  singular: 'local',
  plural: 'locais',
};

export default function PlacesScreen() {
  return (
    <SavedNamesScreen
      list={listPlaces}
      add={addPlace}
      rename={renamePlace}
      remove={deletePlaces}
      deleteMessage={async (db, places) => {
        const one = places.length === 1;
        const leaves = one ? 'Ele sai' : 'Eles saem';
        const count = await countPurchasesAtPlaces(db, places);
        return count === 0
          ? `${leaves} da lista de locais.`
          : `${leaves} da lista de locais e de ${pluralize(count, 'compra', 'compras')}, que ${count === 1 ? 'fica' : 'ficam'} sem local.`;
      }}
      maxLength={MAX_PLACE_LENGTH}
      texts={TEXTS}
    />
  );
}
