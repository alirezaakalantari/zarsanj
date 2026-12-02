// Package api embeds the OpenAPI spec so the server can serve it at /openapi.yaml.
package api

import _ "embed"

//go:embed openapi.yaml
var Spec []byte
