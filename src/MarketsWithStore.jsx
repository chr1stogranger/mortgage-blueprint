// Markets with its store. Markets is the only screen that reads the Redux
// store, so the store, its slice and the Redux library ride in Markets' own
// file and are fetched the first time Markets opens, not on every visit.
// The store is one object for the page, so every Markets on screen (the full
// view and the split pane) shares it, and it keeps its state while closed.
import { Provider } from 'react-redux';
import store from './store/store';
import Markets from './Markets';

export default function MarketsWithStore(props) {
  return (
    <Provider store={store}>
      <Markets {...props} />
    </Provider>
  );
}
