import { findSites } from './siting'
self.onmessage = ({ data }) => self.postMessage(findSites(data.surface, data.id, data.mirror, data.bounds))
