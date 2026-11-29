# Cocoda SDK
[![Test and build](https://github.com/gbv/cocoda-sdk/actions/workflows/test-and-build.yml/badge.svg)](https://github.com/gbv/cocoda-sdk/actions/workflows/test-and-build.yml)
[![GitHub package version](https://img.shields.io/github/package-json/v/gbv/cocoda-sdk.svg?label=version)](https://github.com/gbv/cocoda-sdk)
[![NPM package name](https://img.shields.io/badge/npm-cocoda--sdk-blue.svg)](https://www.npmjs.com/package/cocoda-sdk)
[![standard-readme compliant](https://img.shields.io/badge/readme%20style-standard-brightgreen.svg)](https://github.com/RichardLitt/standard-readme)

> SDK for [Cocoda](https://github.com/gbv/cocoda) and [coli-conc](https://coli-conc.gbv.de/) services

## Table of Contents

- [Install](#install)
- [Usage](#usage)
  - [Command line client](#command-line-client)
  - [Import](#import)
  - [Multiple Instances](#multiple-instances)
  - [Configuration](#configuration)
  - [Providers](#providers)
  - [Services](#services)
  - [Authenticated Requests](#authenticated-requests)
- [API](#api)
  - [General](#general)
  - [Concept Schemes](#concept-schemes)
  - [Concepts](#concepts)
  - [Concordances](#concordances)
  - [Mappings](#mappings)
  - [Registries](#registries)
  - [Annotations](#annotations)
  - [Occurrences](#occurrences)
  - [Types](#types)
  - [Errors](#errors)
- [Maintainers](#maintainers)
- [Contributing](#contributing)
- [License](#license)

## Install
```bash
npm i cocoda-sdk
```

We also provide a browser bundle <https://cdn.jsdelivr.net/npm/cocoda-sdk@2/dist/cocoda-sdk.js>

[![](https://data.jsdelivr.com/v1/package/npm/cocoda-sdk/badge?style=rounded)](https://www.jsdelivr.com/package/npm/cocoda-sdk)

## Usage

### Command line client

The command line client `cdk` does not cover all functionality but it can be used for common queries and testing.

### Import
cocoda-sdk exports a default instance, so the same object is used on each import of cocoda-sdk. We recommend using this instance over creating one's own.

```js
const { cdk } = require("cocoda-sdk") // CommonJS
import { cdk } from "cocoda-sdk" // ESM
```

Since cocoda-sdk is an ES module, we'll use the `import`/`export` syntax in the rest of the documentation.

cocoda-sdk also exports some other members:
- `CocodaSDK` - the class that is behind the default instance
- `errors` - see [Errors](#errors)
- `providers` - an object with all provider classes
- All individual provider classes - see [Providers](#providers)
  - Note: You need to append `Provider` to the names, e.g. `LocalMappings` is exported as `LocalMappingsProvider`.
- `addAllProviders` - a method that adds all avaiable providers to an instance
  - Can be called without parameters to add to the default instance. Useful if you need all providers.

### Multiple Instances

The `createInstance` method can be used to create a new and independent instance with a separate configuration if needed:

```js
const newCdk = cdk.createInstance(config)
```

### Configuration
cocoda-sdk can be configured after import:

```js
import { cdk } from "cocoda-sdk"
cdk.setConfig(config)
```

The configuration can also be loaded from a URL:

```js
import { cdk } from "cocoda-sdk"
await cdk.loadConfig("https://raw.githubusercontent.com/gbv/cocoda/dev/config/cocoda.default.json")
```

The configuration is a JSON object corresponding the the [configuration format of Cocoda](https://github.com/gbv/cocoda#configuration). In particular, the configuration contains an array property `registries` holding a list of [services](#services).

If you use cocoda-sdk [with one single service](#using-a-single-service) only, configuration might not be necessary.

### Providers

Providers allow access to different types of APIs.

The following providers are offered in cocoda-sdk by default:
- `Base` - the base provider that all other providers have to inherit from
- `ConceptApi` - access to concept schemes and concepts via JSKOS API ([jskos-server] and compatible implementations)
- `MappingsApi` - access to concordances, mappings, and annotations via [jskos-server]

The following providers are also exported, but have to be added via `cdk.addProvider`:
- `LocalMappings` - access to local mappings via [localForage](https://github.com/localForage/localForage) (only available in browser)
- `SkosmosApi` - access to concept schemes and concepts via a [Skosmos](https://github.com/NatLibFi/Skosmos) API
- `OlsApi`- access to ontologies via Ontology Lookup Service (OLS) API Version 2 (experimental)
- `LocApi` - access to concept schemes and concepts via the [Library of Congress Linked Data Service](https://id.loc.gov/)
  - **This integration is currently experimental and only supports LCSH and LCNAF.**
- `Skohub` - access to concept schemes and concepts via a [SkoHub Vocabs](https://blog.lobid.org/2019/09/27/presenting-skohub-vocabs.html)
  - **This integration is currently experimental. Only vocabularies that use a [slash namespace pattern]([hash](https://www.w3.org/2001/sw/BestPractices/VM/http-examples/2006-01-18/#slash)) with dereferenceable URIs are supported.**
- `LobidApi` - access to GND via [lobid](https://lobid.org)
  - **This integration is currently experimental.**
- `MyCoRe` - access to vocabularies via [MyCoRe](https://www.mycore.de/)
  - **This integration is currently experimental. Only one vocabulary per service is supported. Not recommended for large vocabularies as all of the vocabulary data is loaded and kept in memory.**
- `ReconciliationApi` - access to mapping suggestions via a [Reconciliation Service API](https://reconciliation-api.github.io/specs/draft/)
- `OccurrencesApi` - access to concept occurrences via [occurrences-api](https://github.com/gbv/occurrences-api) (will be changed to [occurrences-server](https://github.com/gbv/occurrences-server) in the future)
- `LabelSearchSuggestion` - access to mapping suggestions using other services' search endpoints (using [jskos-server])
- `ModApi` - (experimental) access to concept schemes and concepts via a [MOD](https://github.com/FAIR-IMPACT/MOD) API
- `MeshApi` - (experimental) access to concepts via the SPARQL enpoint of the [Medical Subject Headings](http://bartoc.org/api-type/mesh) RDF vocabulary

To add a provider, append `Provider` to its name and import it together with `cdk`:

```js
import { cdk, LocApiProvider } from "cocoda-sdk"
cdk.addProvider(LocApiProvider)
```

Note that in the browser bundle, all providers listed above are included and do not have to be added separately.

Please refer to each provider's documentation for how exactly to configure that provider: [Documentation](https://gbv.github.io/cocoda-sdk/)

#### Provider Configuration

Different Providers can be configured using different Parameters:

- `Base`
	- `provider` (name of the provider)
	- `uri` (URI for API access)
	- `timeout` (timeout for api calls, default '200,000')
- `LobidApi`, `MeshApi`
	- `provider`
- `LocalMappings`, `LocApi`, `LabelSearchSuggestion`
	- `provider`, `uri`
- `ConceptApi`, `MappingsApi`, `MyCoRe`, `OccurrencesApi`
	- `provider`, `uri`, `api`
- `SkosmosApi`
  - `provider`
	- `schemes` (Array of `scheme`-objects, each specified by an `uri` and a `VOCID`)
- `OlsApi`- access to ontologies via Ontology Lookup Service (OLS) API Version 2 (experimental)
	- `provider`, `uri`
  - `language` (language for labels, default 'en')
- `Skohub`
	- `provider`, `uri`
	- `schemes` (Array of `scheme`-objects, each specified by an `uri`)
- `ReconciliationApi`
	- `provider`, `uri`, `api`
	- `schemes` (Array of `scheme`-objects, each specified by an `uri`)
- `ModApi`
	- `provider`, `uri`, `language`
	- `cleancontext` (remove @context, default 'true')
	- `backendTimeout` (Timeout for mod endpoints, default '60,000')

#### Custom providers

It is also possible to add custom providers that inherit from BaseProvider:

```js
import { cdk, BaseProvider } from "cocoda-sdk"

export class CustomProvider extends BaseProvider {
  static providerName = "Dummy" 
  // static providerType = "..."    // Optional URI from https://bartoc.org/api-type/

  getConcepts() {
    return [
      { prefLabel: { en: "Hello!" } },
    ]
  }
}

cdk.addProvider(CustomProvider)
```

See [`examples/custom-provider.js`](https://github.com/gbv/cocoda-sdk/blob/main/examples/custom-provider.js) for an extended example.

### Services

*Services have also been called registries until cocoda-sdk 3.7.0 but the name was changed to not confuse with JSKOS Registries!*

A service is an individual source of data, for instance a set of concept schemes available from a specific terminology web service.

For most providers the service configuration must include an `api` URI from [BARTOC vocabulary API types](http://bartoc.org/en/node/20002).
Further, an optional timeout parameter can be provided:

```json
{
  "api": "http://bartoc.org/api-type/skosmos",
  "endpoint": "https://www.loterre.fr/skosmos/905/",
  "timeout": 200000
}
```

Some services can also be configured with the name of the access provider (`provider`) instead:

```json
{
  "provider": "LocalMappings"
}
```

A list of available providers can be found [above](#providers). Most providers need additional properties to work correctly.

#### Endpoint Determination

For many providers, you need to specify one or more endpoints on the service object for it to work. There are, however, three steps in which these endpoints are determined:

1. By explicitly specifying an endpoint on the service object.
2. By performaning a request to the provider's `/status` endpoint and parsing its result (which is done in `service.init()`).
3. By implication using the `api` base URL.

Values set earlier in these steps will never be overwritten by later steps. That means to disable an endpoint explicitly, you can set it to `null` when configuring the service. Also, if step 2 is successful, it will be assumed that no further endpoints exist and all missing endpoints will be set to `null`, i.e. essentially skipping step 3.

#### Using a Single Service

If you only have a single service you want to access, you can initialize it as follows:

```js
import { cdk, LocalMappingsProvider } from "cocoda-sdk"
// Local mappings are not included by default
cdk.addProvider(LocalMappingsProvider)
const service = cdk.initializeRegistry({
  provider: "LocalMappings",
  uri: "http://coli-conc.gbv.de/registry/local-mappings",
  timeout: 20000
})
// Now, access methods are available on the service:
service.getMappings()
```

Most Providers can also be initialized with API Type URI from [BARTOC vocabulary API types list](https://bartoc.org/en/node/20002):

```js
const service = cdk.initializeRegistry({
  api: "http://bartoc.org/api-type/skosmos",
  endpoint: "https://www.loterre.fr/skosmos/905/",
  timeout = 20000
})
```

It's also possible to directly use Provider classes.

#### Using services from a configuration

If you initialize cocoda-sdk with a [configuration](#configuration), it will initialize all included services automatically. Those services are then accessible via `cdk.config.registries`. Alternatively, you can retrieve services by URI:

```js
// After setting up cdk
const service = cdk.getServiceForUri("...")
```

### Authenticated Requests
The following is a barebones example on how to use cocoda-sdk together with [`login-client`](https://github.com/gbv/login-client).

Prerequisites:
- A local instance of [Login Server](https://github.com/gbv/login-server) running on `localhost:3004`
  - Needs a configured identity provider with at least one user
  - The HTTP server that is serving the example below must be configured under `ALLOWED_ORIGINS`
  - The user must already be logged in
- A local instance of [JSKOS Server](https://github.com/gbv/jskos-server) running on `localhost:3000`
  - The Login Server's public key must be configured
  - Mappings must be enabled for authenticated users (is given for the default configuration)

See also the code comments inside the example.

<!-- TODO: Offer modern ESM example. -->

```html
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Test</title>
</head>
<body>
<!-- login-client, cocoda-sdk -->
<script src="https://cdn.jsdelivr.net/npm/gbv-login-client@0"></script>
<script src="https://cdn.jsdelivr.net/npm/cocoda-sdk@2"></script>
<script>
// Initialize mapping service at localhost:3000
const service = CDK.cdk.initializeRegistry({
  provider: "MappingsApi",
  uri: "local:mappings",
  status: "http://localhost:3000/status",
})
// Note: This is an async function, so we might be dealing with race conditions here.
service.init()
// Create client to connect to Login Server at localhost:3004
let client = new LoginClient("localhost:3004", { ssl: false })
let user
// Add listener for all event types
client.addEventListener(null, event => {
  switch (event.type) {
    case LoginClient.events.connect:
      // At this point, we don't know whether the user has logged in yet, but we can try
      console.log(service.isAuthorizedFor({ type: "mappings", action: "create", user }))
      break
    case LoginClient.events.login:
      // Update user
      user = event.user
      // Now we know the user is logged in, so this should return true
      // Note that if the user is already logged in, this event will fire before connected
      console.log(service.isAuthorizedFor({ type: "mappings", action: "create", user }))
      break
    case LoginClient.events.update:
      // Update user
      user = event.user
      break
    case LoginClient.events.about:
      // Register the server's public key in the service
      service.setAuth({ key: event.publicKey })
      break
    case LoginClient.events.token:
      // On every token update, update the token in the service
      service.setAuth({ bearerToken: event.token })
      break
  }
})
// Start connection to client
client.connect()
</script>
</body>
</html>
```

Note that for a real application, there are more things necessary:
- Track whether the client is connected and whether the user is logged in
- Tell the user to log in if necessary
- Check if the `init()` call finished before making requests (might not be necessary because requests will wait for initialization)
- Error handling
- etc.

You can find more in-depth examples here:
- The [Vuex store module for authentication in Cocoda](https://github.com/gbv/cocoda/blob/dev/src/store/modules/auth.js).
  - Even if you're not using Vue.js, this can be helpful.
  - Cocoda is using cocoda-sdk extensively, so other parts of the code might also be helpful. It has gotten pretty big and complex though.
- The [API page of Login Server](https://github.com/gbv/login-server/blob/main/views/api.ejs). This is merely an example on how to use `login-client`.

## API

A cocoda-sdk instance itself offers only a handful of methods. The actual access to APIs happens through [services](#services). The following list of methods assume either an instance of cocoda-sdk (`cdk.someMethod`) or an initialized service (`service.someMethod`). Documentation for service methods is on a per-provider basis. While the API should be the same for a particular methods across providers, the details on how to use it might differ.

Please refer to the [documentation](https://gbv.github.io/cocoda-sdk/CocodaSDK.html) for a list of methods of for cocoda-sdk instances.

### General

- [init](https://gbv.github.io/cocoda-sdk/BaseProvider.html#init)

- [isAuthorizedFor](https://gbv.github.io/cocoda-sdk/BaseProvider.html#isAuthorizedFor)

- [checkAuth](https://gbv.github.io/cocoda-sdk/BaseProvider.html#checkAuth)

- `supportsScheme`. Implemented by:
  - [BaseProvider](https://gbv.github.io/cocoda-sdk/BaseProvider.html#supportsScheme)
  - [LabelSearchSuggestionProvider](https://gbv.github.io/cocoda-sdk/LabelSearchSuggestionProvider.html#supportsScheme)

- `setAuth`
  - Implemented by [BaseProvider](https://gbv.github.io/cocoda-sdk/BaseProvider.html#setAuth)

- setRetryConfig
  - Implemented by [BaseProvider](https://gbv.github.io/cocoda-sdk/BaseProvider.html#setRetryConfig)

- getCancelTokenSource

  - Implemented by [BaseProvider](https://gbv.github.io/cocoda-sdk/BaseProvider.html#getCancelTokenSource)

### Concept Schemes

- `getSchemes`    
    - [ConceptApiProvider](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#getSchemes)
    - [SkosmosApiProvider](https://gbv.github.io/cocoda-sdk/SkosmosApiProvider.html#getSchemes)
    - ...

- `vocSearch`
    - [ConceptApiProvider](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#vocSearch)
    - ...

- `vocSuggest`
    - [ConceptApiProvider](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#vocSuggest)

### Concepts

#### getTop
- [ConceptApiProvider - getTop](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#getTop)
- ...

#### getConcepts
- [ConceptApiProvider - getConcepts](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#getConcepts)
- [SkosmosApiProvider - getConcepts](https://gbv.github.io/cocoda-sdk/SkosmosApiProvider.html#getConcepts)
- ...

#### getNarrower
- [ConceptApiProvider - getNarrower](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#getNarrower)
- [SkosmosApiProvider - getNarrower](https://gbv.github.io/cocoda-sdk/SkosmosApiProvider.html#getNarrower)
- ...

#### getAncestors
- [ConceptApiProvider - getAncestors](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#getAncestors)
- [SkosmosApiProvider - getAncestors](https://gbv.github.io/cocoda-sdk/SkosmosApiProvider.html#getAncestors)
- ...

#### search
- [ConceptApiProvider - search](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#search)
- [SkosmosApiProvider - search](https://gbv.github.io/cocoda-sdk/SkosmosApiProvider.html#search)
- ...

#### suggest
- [ConceptApiProvider - suggest](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#suggest)
- [SkosmosApiProvider - suggest](https://gbv.github.io/cocoda-sdk/SkosmosApiProvider.html#suggest)
- ...

### Concordances

#### getConcordances
- [MappingsApiProvider - getConcordances](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#getConcordances)
- ...

#### postConcordance
- [MappingsApiProvider - postConcordance](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#postConcordance)
- ...

#### putConcordance
- [MappingsApiProvider - putConcordance](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#putConcordance)
- ...

#### patchConcordance
- [MappingsApiProvider - patchConcordance](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#patchConcordance)
- ...

#### deleteConcordance
- [MappingsApiProvider - deleteConcordance](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#deleteConcordance)
- ...

### Mappings

#### getMappings
- [MappingsApiProvider - getMappings](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#getMappings)
- [LocalMappingsProvider - getMappings](https://gbv.github.io/cocoda-sdk/LocalMappingsProvider.html#getMappings)
- [ReconciliationApiProvider - getMappings](https://gbv.github.io/cocoda-sdk/ReconciliationApiProvider.html#getMappings)
- [LabelSearchSuggestionProvider - getMappings](https://gbv.github.io/cocoda-sdk/LabelSearchSuggestionProvider.html#getMappings)
- [OccurrencesApiProvider - getMappings](https://gbv.github.io/cocoda-sdk/OccurrencesApiProvider.html#getMappings)

#### getMapping
- [MappingsApiProvider - getMapping](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#getMapping)
- [LocalMappingsProvider - getMapping](https://gbv.github.io/cocoda-sdk/LocalMappingsProvider.html#getMapping)

#### postMapping
- [MappingsApiProvider - postMapping](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#postMapping)
- [LocalMappingsProvider - postMapping](https://gbv.github.io/cocoda-sdk/LocalMappingsProvider.html#postMapping)

#### postMappings
- [BaseProvider - postMappings](https://gbv.github.io/cocoda-sdk/BaseProvider.html#postMappings)

#### putMapping
- [MappingsApiProvider - putMapping](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#putMapping)
- [LocalMappingsProvider - putMapping](https://gbv.github.io/cocoda-sdk/LocalMappingsProvider.html#putMapping)

#### patchMapping
- [MappingsApiProvider - patchMapping](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#patchMapping)
- [LocalMappingsProvider - patchMapping](https://gbv.github.io/cocoda-sdk/LocalMappingsProvider.html#patchMapping)

#### deleteMapping
- [MappingsApiProvider - deleteMapping](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#deleteMapping)
- [LocalMappingsProvider - deleteMapping](https://gbv.github.io/cocoda-sdk/LocalMappingsProvider.html#deleteMapping)

#### deleteMappings
- [BaseProvider - deleteMappings](https://gbv.github.io/cocoda-sdk/BaseProvider.html#deleteMappings)

### Registries

- [getRegistries](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#getRegistries)

### Annotations

- [getAnnotations](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#getAnnotations)
- [postAnnotation](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#postAnnotation)
- [putAnnotation](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#putAnnotation)
- [patchAnnotation](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#patchAnnotation)
- [deleteAnnotation](https://gbv.github.io/cocoda-sdk/MappingsApiProvider.html#deleteAnnotation)

### Occurrences

- [getOccurrences](https://gbv.github.io/cocoda-sdk/OccurrencesApiProvider.html#getOccurrences)

### Types

`getTypes({ scheme })` returns a list of [types](https://gbv.github.io/jskos/#resource-and-property-types) for some concept scheme(s). Implemented by:

- [ConceptApiProvider](https://gbv.github.io/cocoda-sdk/ConceptApiProvider.html#getTypes)
- [SkosmosApiProvider](https://gbv.github.io/cocoda-sdk/SkosmosApiProvider.html#getTypes)
- [OlsApiProvider](https://gbv.github.io/cocoda-sdk/OlsApiProvider.html#getTypes)
- [LobidApiProvider](https://gbv.github.io/cocoda-sdk/LobidApiProvider.html#getTypes)

### Errors
cocoda-sdk defines some custom errors, grouped in exporteable object `errors`:

```js
import { errors } from "cocoda-sdk"
```

The following errors are defined:
- `CDKError` - generic error
- `MethodNotImplementedError` - called method is available, but not implemented by the provider
- `InvalidOrMissingParameterError` - a parameter is missing or invalid
- `BackendError` - a response was received, but there was a problem on the backend
- `BackendUnavailableError` - no response was received, but the client's internet connection seems to be working
- `NetworkError` - there was a problem with the network
- `InvalidRequestError` - the request was invalid
- `MissingApiUrlError` - the API URL necessary to make this request is not defined on the registry

For details about the errors, refer to the [documentation](https://gbv.github.io/cocoda-sdk/index.html).

## Maintainers
- [@nichtich](https://github.com/nichtich)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md)

## License
MIT Copyright (c) 2021- Verbundzentrale des GBV (VZG)

[jskos-server]: https://github.com/gbv/jskos-server
