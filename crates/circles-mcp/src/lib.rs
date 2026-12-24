//! The MCP server. It calls the HTTP API with the key of an agent, and never opens the address book
//! itself.
//!
//! The tools are the operations of the registry an agent may call, under the same names and with the
//! same answers. What only the owner does has no tool.

use std::sync::Arc;

use circles_api::client::Client;
use circles_ops::Problem;
use rmcp::ServiceExt;

mod agent;
mod prompts;
mod resources;
mod tools;

use agent::Agent;

/// How the server is reached. Asked before each call, because the app may have been
/// closed or opened since the last one.
pub trait Reach: Send + Sync + 'static {
    fn client(&self) -> Result<Client, Problem>;
}

/// Answers an agent over the standard input and output, until it leaves.
pub fn serve(reach: Arc<dyn Reach>) -> std::io::Result<()> {
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(1)
        .enable_all()
        .build()?;
    let served = runtime.block_on(async {
        let running = Agent::new(reach)
            .serve(rmcp::transport::io::stdio_pipes())
            .await
            .map_err(std::io::Error::other)?;
        running.waiting().await.map_err(std::io::Error::other)?;
        Ok(())
    });
    // Reading the standard input cannot be interrupted: the process ends without it.
    runtime.shutdown_background();
    served
}
