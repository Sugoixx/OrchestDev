export class EventBus {
  #clients = new Set();

  subscribe(response) {
    this.#clients.add(response);
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*"
    });
    response.write("\n");

    response.on("close", () => {
      this.#clients.delete(response);
    });
  }

  publish(event) {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of this.#clients) {
      client.write(payload);
    }
  }
}
