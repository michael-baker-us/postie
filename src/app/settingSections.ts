import { fontNames } from './Fonts'

// Shared by the settings filter and workspace search.
export const settingSections = {
  Appearance: 'Color theme · Fonts · App size · Small · Medium · Large · ' + fontNames.join(' · '),
  'Sidebar & tabs':
    'Navigation rail · Sidebar width · Collection tree view · Folders · Collections only · Hidden · Full sidebar · Show tree lines · Tab grouping · Custom · Keep tabs open · Preview · Share tabs across rail sections · Status filters · Open · Pinned · Unsaved · Grouped',
  Layout:
    'Two-pane view · Side by side · Stacked · Horizontal · Vertical · Split ratio · 50/50 · Show console · Console height',
  Requests:
    'Request timeout · Automatically follow redirects · Variable autocomplete · Request tab · Script tab · Pre-request · Post-response · Params · Authorization · Headers · Body · Scripts · Clear session cookies',
  Responses:
    'Response tab · Headers · Cookies · Test Results · Body view · Pretty · Raw · Preview · Format · Auto · JSON · Text · JavaScript · Word wrap lines',
  Workspace: 'Active environment · Workspace details · Keyboard shortcuts',
}
