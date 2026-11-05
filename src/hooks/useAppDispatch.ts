import { useDispatch } from 'react-redux';
import { UnknownAction } from 'redux';
import { ThunkDispatch } from 'redux-thunk';

// react-redux 9 types `useDispatch()` as a plain Dispatch; the legacy store dispatches thunks.
export const useAppDispatch = useDispatch.withTypes<ThunkDispatch<any, unknown, UnknownAction>>();
