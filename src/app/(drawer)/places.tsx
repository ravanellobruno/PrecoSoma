import { SavedNamesScreen } from '@/components/saved-names-screen';
import { addPlace, countPurchasesAtPlace, deletePlace, listPlaces } from '@/db';
import { pluralize } from '@/lib/format';

// Same limit as the place field of a purchase.
const MAX_PLACE_LENGTH = 60;

const TEXTS = {
  inputLabel: 'Nome do local',
  duplicateTitle: 'Local já cadastrado',
  emptyTitle: 'Nenhum local cadastrado',
  emptyHint: 'Os locais cadastrados aqui são sugeridos ao digitar o local das compras.',
};

export default function PlacesScreen() {
  return (
    <SavedNamesScreen
      list={listPlaces}
      add={addPlace}
      remove={deletePlace}
      deleteMessage={async (db, place) => {
        const count = await countPurchasesAtPlace(db, place.name);
        return count === 0
          ? 'Ele sai da lista de locais.'
          : `Ele sai da lista de locais e de ${pluralize(count, 'compra', 'compras')}, que ${count === 1 ? 'fica' : 'ficam'} sem local.`;
      }}
      maxLength={MAX_PLACE_LENGTH}
      texts={TEXTS}
    />
  );
}
