using System;
using System.Diagnostics;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using BlazorDemo.DataProviders;

namespace BlazorDemo.Wasm.DataProviders.Implementation {
    public class DocumentProviderWasm : IDocumentProvider {
#pragma warning disable DX0006
        HttpClient httpClient;

        public DocumentProviderWasm(HttpClient httpClient) {
            this.httpClient = httpClient;
        }

        public async Task<byte[]> GetDocumentAsync(string name, CancellationToken cancellationToken = default) {
            return await httpClient.GetByteArrayAsync($"data/documents/{Uri.EscapeDataString(name)}", cancellationToken);
        }
#pragma warning restore DX0006
    }
}
