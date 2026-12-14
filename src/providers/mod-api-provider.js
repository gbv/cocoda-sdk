import { isValidUri } from "jskos-tools"
import BaseProvider from "./base-provider.js"

/**
 * MOD API.
 *
 * MOD (Metadata Object Description) is a service that provides access to metadata artifacts such as vocabularies, concept schemes, and related resources via a RESTful API.
 *
 * @extends BaseProvider
 * @category Providers
 */
export default class ModApiProvider extends BaseProvider {

  // #### PROPERTIES ####

  static providerName = "ModApi"
  static providerType = "http://bartoc.org/api-type/mod"
  static supports = {
    registries: true,
    schemes: true,
    top: false,
    data: false,
    concepts: true,
    narrower: false,
    ancestors: false,
    types: false,
    suggest: false,
    search: false,
    auth: false,
    mappings: false,
    concordances: false,
    annotations: false,
    occurrences: false,
  }

  // #### API REQUESTS ####

  async _request(url) {
    if (url) {
      const result = await this.client.request({
        method: "get",
        url,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, application/ld+json",
        },
        _skipAdditionalParameters: true, // don't add default language and auth
      })
      if (!result?._url || Object.keys(result).length != 1){
        return result
      }
    }
  }

  /**
   * Constructs the full API URL for a given endpoint.
   * @param {Array} endpoint - API Endpoint following the base URL
   * @param {Object} params - An object containing query parameters as key-value pairs.
   * @returns {string} The full URL. Returns undefined if any part is undefined.
   * @private
   */
  _getApiUrl(endpoint, params) {
    let result = `${this._api.api}${endpoint}`

    if (this._jskos && this._jskos.backendTimeout) {
      if (!params) {
        params = {}
      }
      if (!params.timeout) {
        params.timeout = this._jskos.backendTimeout
      }
    }

    // If params are provided, append them as query parameters
    if (params) {
      const paramString = Object.keys(params)
        .map((k) => `${k}=${encodeURIComponent(params[k])}`)
        .join("&")
      result += (result.includes("?") ? "&" : "?") + paramString
    }
    return result
  }

  /**
   * @private
   */
  get _language() {
    return this._jskos.language || this.languages[0] || this._defaultLanguages[0] || "en"
  }
  
  _artefactsToJSKOS(artefacts, type) {
    let items = []
    for (const artefact of artefacts) {
      const item = this._artefactToJSKOS(artefact, type)
      if (item) {
        items.push(item)
      } else {
        console.warn("JSKOS transformation failed for concept: ", artefact)
      }
    }
    return items
  }

  // _modToJskosManual(artefact) {
  _artefactToJSKOS(artefact, type) {
    const lan = artefact.language || this._language || "en"
    const item = { type: [type] }
    // artefact.rightsHolder
    // artefact.backend_type
    // artefact.createdWith
    // artefact.keywords
    // artefact.contactPoint
    if (artefact.subject) {
      item.subject = [artefact.subject]
    }
    // artefact.obsolete // boolean
    // artefact.accrualMethod
    // artefact.accrualPeriodicity
    // artefact.status
    // artefact.bibliographicCitation
    // artefact.semanticArtefactRelation
    // artefact.coverage
    // artefact.competencyQuestion
    // artefact.title
    // artefact.acronym
    // artefact.accessRights
      
    if (artefact.includedInDataCatalog) {
      item.api = [artefact.includedInDataCatalog]
    }

    // TYPES
    if (artefact.type && artefact.type !== type) {
      item.type.push(artefact.type)
    }

    // NOTATION
    if (artefact.source_name) {
      item.notation = [artefact.source_name]
    }
    if (artefact.short_form){
      if (!item.notation) {
        item.notation = [artefact.short_form]
      } else {
        item.notation.push(artefact.short_form)
      }
    }
    if (artefact.label){
      item.prefLabel = { [lan]: artefact.label }
    }
    if (artefact.synonyms){
      item.altLabel = { [lan]: artefact.synonyms }
    }
    if (artefact.description) {
      item.definition = { [lan]: artefact.description }
    }
    if (artefact.language){
      item.languages = artefact.language
    }

    // IRIs, URLs...
    const ids = [ artefact["@id"], artefact.iri ].filter(Boolean)
    if (ids.length) {
      item.uri = ids.shift()
    }
    if (artefact.identifier) {
      ids.push(artefact.identifier)
    }
    if (artefact.id) {
      ids.push(artefact.id)
    }
    if (ids.length) {
      item.identifier = ids
    }
    if (artefact.source) {
      item.source = [artefact.source]
    }
    if (artefact.source_url) {
      item.namespace = artefact.source_url
    }
    if (artefact.landingPage) {
      item.url = artefact.landingPage
    }

    // METADATA
    if (artefact.version) {
      item.version = artefact.version
    }
    // artefact.versionIRI
    if (artefact.modified) {
      item.modified = artefact.modified
    }
    if (artefact.created) {
      item.created = artefact.created
    }
    // item.startDate
    if (artefact.hasFormat) {
      item.format = artefact.hasFormat
    }
    if (artefact.license) {
      item.license = [artefact.license]
    }
    if (typeof artefact.creator === "string" && /^([0-9]{4}-){3}[0-9]{3}[0-9X]$/.test(artefact.creator)) {
      item.creator = [{ uri: `https://orcid.org/${artefact.creator}` }]
    }
    // artefact.wasGeneratedBy
    /*
    if (artefact.contributor){
      item.contributor = {}
      item.contributor.prefLabel = {}
      item.contributor.prefLabel[lan] = artefact.contributor
    }
    if (artefact.publisher){
      item.publisher = {}
      item.publisher[lan] = artefact.publisher
    }
    */

    if (artefact.terminologies) {
      item.schemes = artefact.terminologies.map(({uri,label}) => {
        if (uri && isValidUri(uri)) {
          return label ? {uri, prefLabel:{[lan]: label}} : {uri}
        }
      }).filter(Boolean)
    }

    if (artefact.released){
      item.issued = artefact.released
    }
    if (artefact.children){
      item.narrower = {}
      item.narrower[lan] = artefact.children.map(c => this._artefactToJSKOS(c, type))
    }

    return item
  }
  
  // API REQUESTS REGISTRIES

  async _getRegistriesMod(limit) {
    const url = this._getApiUrl("collections", null)
    const artifacts = await this._request(url)
    return limit > 0 ? artifacts.slice(0, limit) : artifacts
  }

  async _getRegistryMod(registryParam) {
    // filter from https://terminology.services.base4nfdi.de/api-gateway/collections?id=...
    const url = this._getApiUrl("collections", {id: registryParam.id})
    return this._request(url)
  }

  // API REQUESTS SCHEMES

  async _getSchemesMod(limit) {
    //https://terminology.services.base4nfdi.de/api-gateway/artefacts
    const url = this._getApiUrl("artefacts", null)
    const artifacts = await this._request(url)
    return limit > 0 ? artifacts.slice(0, limit) : artifacts
  }

  async _getSchemeMod(schemeParam) {
    //https://terminology.services.base4nfdi.de/api-gateway/artefacts/<schemeShort>
    // const schemeShort = await this._schemeShortFromObj(schemeParam)
    if (schemeParam.short) {
      return await this._getSchemeFromShort(schemeParam.short)
    } else if (schemeParam.uri) {
      return await this._getSchemeFromUri(schemeParam.uri)
    }
  }

  async _getSchemeFromShort(short) {
    const url = this._getApiUrl(`artefacts/${encodeURIComponent(short)}`, null)
    return await this._request(url)
  }

  async _getSchemeFromUri(uri) {
    const schemesMod = await this._getSchemesMod()
    if (!schemesMod){
      return
    }
    for (const scheme of await schemesMod) {
      if (
        scheme.source == uri
        || scheme.source_url == uri
        || scheme.source_name == uri
        || scheme["@id"] == uri
        || scheme.iri == uri
        || scheme.includedInDataCatalog && scheme.includedInDataCatalog.includes(uri)
      ) {
        return await scheme
      }
    }
  }

  // API REQUESTS CONCEPTS

  async _getConceptsMod(scheme) {
    // https://terminology.services.base4nfdi.de/api-gateway/artefacts/<schemeShort>/resources/concepts
    let schemeShort = await this._schemeShortFromObj(scheme)
    if (!schemeShort) {
      return []
    }

    // pull page 1
    const url = this._getApiUrl(`artefacts/${encodeURIComponent(schemeShort)}/resources/concepts`, null)
    const pageOne = await this._request(url)
    if (!pageOne){
      return []
    }
    const {page, totalPages, member: conceptsOne} = pageOne

    let concepts = []
    for (const concept of conceptsOne) {
      if (concept) {
        concepts.push(concept)
      }
    }

    // pull remaining pages
    for (let p = page+1; p <= totalPages; p++) {
      const urlPage = this._getApiUrl(`artefacts/${encodeURIComponent(schemeShort)}/resources/concepts`, {page: p})
      const pageP = await this._request(urlPage)
      if (!pageP){
        break
      }
      const {member: conceptsNew} = pageP
      for (const concept of conceptsNew) {
        if (concept) {
          concepts.push(concept)
        }
      }
    }
    return concepts
  }

  async _getConceptsModLimit(scheme, limit) {
    let concepts = await this._getConceptsMod(scheme)
    if (limit && limit > 0) {
      return concepts.slice(0, limit)
    }
    return concepts
  }

  async _getConceptMod(concept) {
    // https://terminology.services.base4nfdi.de/api-gateway/artefacts/<schemeShort>/resources/concepts/<conceptNotation>
    const {conceptNotation, schemeShort} = await this._conceptNotationFromObj(concept)
    // FIXME: notation may need to be escaped
    const url = this._getApiUrl(`artefacts/${encodeURIComponent(schemeShort)}/resources/concepts/${encodeURIComponent(conceptNotation)}`, null)
    return await this._request(url)
  }

  async _getTopMod(scheme) {
    // /artefacts/<schemeShort>/resources/concepts/roots
    let schemeShort = await this._schemeShortFromObj(scheme)
    if (!schemeShort) {
      return []
    }
    const url = this._getApiUrl(`artefacts/${encodeURIComponent(schemeShort)}/resources/concepts/roots`, null)
    return await this._request(url)
  }

  // UTILITIES

  _containsString(obj, searchString) {
    for (const key in obj) {
      const value = obj[key]

      if (typeof value === "string" && value.includes(searchString)) {
        return true
      }

      if (typeof value === "object" && value !== null) {
        if (this.containsString(value, searchString)) {
          return true
        }
      }
    }
    return false
  }

  async _getSchemesContaining(partstring) {
    let schemes = []
    const schemesMod = await this._getSchemesMod()
    for (const scheme of schemesMod) {
      if (this.containsString(scheme, partstring)) {
        schemes.push(scheme)
      }
    }
    return schemes
  }

  async _getSchemeShort(uri) {
    const schemeMod = await this._getSchemeFromUri(uri)
    if (schemeMod) {
      return await schemeMod.short_form.toLowerCase()
    }
  }

  _getconceptNotation(uri) {
    return uri.split("/").pop()
  }

  async _schemeShortFromObj(scheme) {
    if (scheme.short){
      return scheme.short
    } else if (scheme.uri) {
      return await this._getSchemeShort(scheme.uri)
    }
  }

  async _conceptNotationFromObj(concept) {
    if (!concept.inScheme || !concept.inScheme[0]) {
      return
    }
    let schemeShort = await this._schemeShortFromObj(concept.inScheme[0])
    let conceptNotation = concept.notation
    if (!conceptNotation){
      conceptNotation = await this._getconceptNotation(concept.uri)
    }
    return {conceptNotation: conceptNotation, schemeShort: schemeShort}
  }

  // #### OVERRIDE METHODS ####

  /**
   * will be called before the registry is initialized (i.e. it's `/status` endpoint is queries if necessasry)
   * @private
   */
  _prepare() {}

  /**
   * Sets up provider-specific properties.
   * Enables support for mappings in this provider.
   * will be called after registry is initialized (i.e. it's `/status` endpoint is queries if necessary), should be used to set properties on this.has and custom preparations
   * @private
   */
  _setup() {}


  /**
   * Retrieves all registries (terminology collections aka JSKOS Scheme Registries) from the MOD API.
   *
   * @param {Object} [params={}] - Optional parameters for the request.
   * @param {Object} [params.registries] - optional list of registries [{id:<id>}, ..].
   * @param {int} [params.limit] - optional limit for returned registries (if registries is not provided)
 * @param {Object} [params._config] - Additional config options.
   * @returns {Promise<Array>} An array of JSKOS concept schemes.
   * @async
   */
  async getRegistries({registries, limit, ..._config}) {
    let registry_results = []
    let artefacts = []
    if (registries) {
      for (const r of registries) {
        let sc = await this._getRegistryMod(r)
        if (sc) {
          artefacts.push(sc)
        }
      }
    } else {
      artefacts = await this._getRegistriesMod(limit)
    }

    for (const artefact of artefacts) {
      let scheme = await this._artefactToJSKOS(artefact, "http://www.w3.org/ns/dcat#Catalog")
      if (scheme) {
        registry_results.push(scheme)
      } else {
        console.warn("JSKOS transformation failed for artefact: ", artefact)
      }
    }
    return registry_results
  }
  /**
   * Retrieves a single registries (terminology collections aka JSKOS Scheme Registries) from the MOD API.
   *
   * @param {Object} [params={}] - Optional parameters for the request.
   * @param {Object} [params.registry] - specific  of registry to request, {id:<id>}.
   * @param {Object} [params._config] - Additional config options.
   * @returns {Promise<Object>} A JSKOS registry object.
   * @async
   */
  async getRegistry({registry, ..._config}) {
    if (!registry) {
      return
    }
    let artefact = await this._getRegistryMod(registry)
    if (artefact) {
      return await this._artefactToJSKOS(artefact, "http://www.w3.org/ns/dcat#Catalog")
    }
  }


  /**
   * Retrieves all concept schemes from the MOD API.
   *
   * @param {Object} [params={}] - Optional parameters for the request.
   * @returns {Promise<Array>} An array of JSKOS concept schemes.
   * @async
   */
  async getSchemes({schemes, limit, ..._config}) {
    let artefacts = []
    if (schemes) {
      for (const s of schemes) {
        let sc = await this._getSchemeMod(s)
        if (sc) {
          artefacts.push(sc)
        }
      }
    } else {
      artefacts = await this._getSchemesMod(limit)
    }
    return this._artefactsToJSKOS(artefacts, "http://www.w3.org/2004/02/skos/core#ConceptScheme")
  }

  /**
 * Retrieves all concepts from the MOD API.
 *
 * @param {Object} params - The options object.
 * @param {string[]} params.concepts - List of concept objects to request specific concepts.
 * @param {string} params.scheme - A scheme object to request concepts from a specific scheme.
 * @param {number} [params.limit] - Optional limit for results when requesting concepts from a scheme.
 * @param {Object} [params._config] - Additional config options.
 * @returns {Promise<Array>} An array of JSKOS concepts.
 * @async
 */
  async getConcepts({concepts, scheme, limit, ..._config}) {
    if (concepts) {
      let conceptsMod = []
      for (const concept of concepts) {
        let conceptMod = await this._getConceptMod(concept)
        if (conceptMod) {
          conceptsMod.push(conceptMod)
        }
      }
      return this._artefactsToJSKOS(conceptsMod, "http://www.w3.org/2004/02/skos/core#Concept")
    } else if (scheme) {
      const schemaConceptsMod = await this._getConceptsModLimit(scheme, limit)
      return this._artefactsToJSKOS(schemaConceptsMod, "http://www.w3.org/2004/02/skos/core#Concept")
    }
    return []
  }

  /**
 * Retrieves all concepts from the MOD API.
 *
 * @param {Object} params - The options object.
 * @param {string} params.scheme - A scheme object to request concepts from a specific scheme.
 * @param {Object} [params._config] - Additional config options.
 * @returns {Promise<Array>} An array of JSKOS concepts.
 * @async
 */
  async getTop({scheme, ..._config}) {
    if (scheme) {
      const artefacts = await this._getTopMod(scheme, _config)
      return this._artefactsToJSKOS(artefacts, "http://www.w3.org/2004/02/skos/core#Concept")
    }
    return []
  }

  /**
   * Retrieves an array of mappings.
   * @returns {Array} An array containing mapping objects.
   */
  getMappings() {
    const mappings = []
    return mappings
  }
}
