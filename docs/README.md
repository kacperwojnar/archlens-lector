# Documentation

Start with the [main README](../README.md): what the two apps are, how they look and how to start them. The pages below go further.

## I want to use it

| page | what is in it |
| --- | --- |
| [archlens](../archlens/README.md) | the map: scopes, levels, scenes, lenses, drawings, questions, the review of a change, keys |
| [Lector](../lector/README.md) | the conversations, the explanations, settings, lessons, days, the Library, voice, keys |
| [Command line](cli.md) | `start.py`, every `archlens` command with its options, Lector's scripts, the slash commands of Claude Code |
| [Configuration](configuration.md) | accounts and models, settings, ports, every environment variable, every file that is written on your computer |
| [When something does not work](troubleshooting.md) | what you see, why, and what to do |

## I want to know what it does with my code and my conversations

| page | what is in it |
| --- | --- |
| [Security and privacy](security.md) | what is read, what is written, what goes to a model or to the network, who can reach the two servers |

## I want to connect something to it

| page | what is in it |
| --- | --- |
| [Interfaces](api.md) | the MCP server and its 23 tools, the HTTP addresses of both servers, the formats of notes, drawings, packs and the model |
| [Architecture findings](eval-review.md) | the 13 findings that need no model, when each one speaks, and how they were measured |

## I want to change it

| page | what is in it |
| --- | --- |
| [Architecture](architecture.md) | the parts, how data goes through them, every module and what it is for |
| [Development](development.md) | setting up, tests, the shared files, how to add a language, a rule, a lens, a tool, a figure or a source of conversations |
| [Collage](collage.md) | the look: inks, type, motion, how to add a picture |
| [How the explanations are built](learning.md) | the research behind the explanations, and how sure we are of each finding |

## Words used here

| word | meaning |
| --- | --- |
| **atlas** | a project in Lector: its areas, entry points and flows, exact when it comes from archlens |
| **deck** | an explanation in several parts: one page to scroll, or cards that you turn |
| **drawing** | a diagram laid over the map, made by an agent or a person; each line is checked against the code |
| **lens** | a drawing computed from the code alone: states, events, roles, one object, the change |
| **look** (of a model) | one search or one file that a model opens while it answers |
| **member** | a method, function, property, field, constructor or endpoint of a type |
| **module** | a part that is built or shipped by itself, found by its manifest (`.csproj`, `package.json`, …) |
| **note** | a short explanation pinned to a place of a change |
| **outbox** | the folder through which archlens hands things to Lector |
| **pack** | one thing in the outbox: the code of what was picked, how it connects, what the change did |
| **scene** | something that moves through the code, told in steps on the map |
| **scope** | which change lies over the map: none, uncommitted, staged, branch, pull request, a range of commits |
| **tree** | everything explained about one conversation or topic; each question grows a branch |
