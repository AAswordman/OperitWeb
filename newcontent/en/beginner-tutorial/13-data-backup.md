# 13\. Memory bank

The memory bank is used to solve a very practical matter:**After changing the conversation, AI can still find important information from the past.**

It's not the same as context. The context is only responsible for the conversation at hand. If the content is too long, it will be compressed or truncated; the memory bank stores content worth retaining for a long time separately and can be searched later when needed. This eliminates the need to bring the entire chat history with you every time, or explain the same thing to the AI ​​over and over again.

To let AI remember something, the most direct way is to select the memory configuration in the chat settings and turn on "Auto-save memories". If you encounter particularly important content, just click "Manually trigger memory saving". After saving, you can check and modify it in the memory bank, and then let AI search for the content.

## Select the memory configuration first

Open more settings in the chat input area and you can see the "Memory" option. What is selected here is the memory configuration to be used for the current conversation.

<!-- 此处放图：聊天设置中的记忆配置 -->

Memory configuration and user preferences are kept together. For example, if you select "Work", AI will use the "Work" set of user preferences, and will also read and write content to the "Work" memory bank; after switching to "Life", it will switch to another set of memory banks. The original memory has not disappeared, it is just that it is not currently being used.

If you want a certain character card to always use a fixed memory, you can find "Memory Configuration Binding" on the character card editing page, change it to "Fixed Configuration" and select the corresponding configuration. In this way, even if the global memory configuration changes, this character card will continue to use its own bound memory bank.

<!-- 此处放图：角色卡的记忆配置绑定 -->

When the AI clearly remembers something but cannot find it when changing the conversation, look here first. Most of the time it's not that the memory has been deleted, but that the current conversation or character card is using a different memory configuration.

## Save important content in conversations

After "Auto-save memory" is turned on, every time the AI completes a reply, the application will first add this round of conversation to the queue to be sorted. The "memory management" function model will be called in the background to determine whether there is any content worthy of long-term preservation, and then create new memories, or update or merge existing memories.

<!-- 此处放图：自动保存记忆开关与运行状态 -->

Therefore, after turning on automatic saving, there will not be an extra node immediately. By default, the background checks every 5 minutes, and will not start sorting until the number of pending items reaches 5. When the application is completely exited or the background process is cleaned up by the system, the cleaning will also be temporarily stopped. Click the description button next to Autosave to see how many pieces of content are waiting to be processed and how long it will be until the next save.

This process is more suitable for gradual accumulation in normal times. When you have just finished an important task, or you have just determined the requirements that cannot be lost, you don’t need to wait in the queue and just click "Manually trigger memory saving". It will immediately start organizing the current conversation and write valuable content into the memory bank it is using.

You can also add selected user messages to the memory queue in the multi-select menu of the chat history. This function is suitable for situations where you only want to save a few clear requests and don’t want to organize the entire conversation.

Regardless of whether it is saved automatically or manually, it must be judged and summarized by the memory function model in the end, and the chat history is not copied as it is. Therefore, it may combine several rounds of conversations into one memory, or it may think that ordinary small talk has no preservation value. When the results are not saved for a long time, you should first check whether the "memory management" function model can be used normally.

## Organize in memory bank

Enter the "Memory Library" from the main navigation of the application, and you will see a diagram composed of nodes and connections. A node is a memory, and a connection indicates a relationship between two memories. Click on the node to view the text, source, importance, folder and other information, and you can continue to edit or delete it.

<!-- 此处放图：记忆库主界面 -->

The folder button to the left of the search box at the top opens the navigation bar. Here you can switch between different memory configurations and create and organize folders. Folder support `/` Represents hierarchy, for example `工作/Operit/发布`. When there is more content, separate it by project or person, and the search will be much more accurate than mixing it all together.

lower right corner `+` Used to create memories manually, and the File button to import documents. After the connection button is turned on, click two nodes in sequence to establish a directional relationship; the box selection button is used to select and delete nodes in batches.

<!-- 此处放图：文件夹导航和右下角操作按钮 -->

Ordinary memory is suitable for holding a clear fact, conclusion or preference. It is best to write the topic directly in the title, and then tell the whole story in the body. For example, if the title reads "Operit official website publishing method", it will be more easily searched than "Website issues discussed before".

PDF, Word and text files can be imported directly via the File button. After importing, they will appear as document nodes, and the text will be broken into multiple parts by paragraphs. When this document is searched for in the future, AI will only read the relevant paragraphs and will not insert the entire document into context at once. Scanned documents, encrypted files or complex layouts may be incompletely extracted. It is best to click on them after importing to check.

<!-- 此处放图：创建普通记忆和导入文档 -->

Connections are mainly used to express the relationship between memories. For example, if a certain project uses a certain technology, or a problem is caused by another reason, corresponding connections can be established. When a search hits a node, nodes that are more closely related to it are more likely to be found. However, there is no need to connect connections everywhere to make the map look good. Too much confusion will bring out irrelevant content.

Deleting a folder will only move the memories in it to "Uncategorized" and will not delete the memories together. Deleting memory nodes and connections cannot be undone. Before batch processing, it is best to export the memory library in "Settings -\> Data Backup and Recovery".

## Give memory to AI

After the memory is saved, you can directly say to the AI "Go to the memory bank to find how this problem was solved last time." AI will call `query_memory`, search for relevant nodes from the current memory configuration; when a document is found, it will continue to search for relevant paragraphs in the document.

If you only want it to query a certain item, you can open the attachment menu of the input box, select "Memory", and then check one or more folders.

<!-- 此处放图：附件菜单中的记忆入口和文件夹选择 -->

After sending, the application will not paste the entire folder directly into the message, but will hand over these folders to the AI as a search range. AI will decide whether to query and what keywords to use based on the current problem. This range only follows the current message and is not permanently bound; you need to add it again the next time you want to limit the folder.

Memory retrieval relies on built-in tools. After closing the tool, the AI cannot be called even if the memory folder is attached. `query_memory` Read the contents inside.

## If the search is not accurate, adjust the settings again.

The gear at the top of the memory bank opens Memory Search Settings. The default configuration mainly relies on title keywords, and there is no need to configure the vector model first for normal use. Giving a memory a clear title and placing the contents into appropriate folders is often more effective than adjusting various weights from the beginning.

<!-- 此处放图：记忆搜索设置 -->

When there are a lot of memories and documents, or there are often different versions of the same thing, the cloud vector model can be enabled. Here you need to fill in the API endpoint, API Key and model name that are compatible with the OpenAI Embeddings format. After saving, adjust the "Vector Weight" to greater than 0, and click "Complete Vector and Rebuild Index" so that the previously saved memory will participate in vector search. If you change the vector model in the future, you should also regenerate it.

In the "Simulated Search" in the settings, you can directly enter a question to see which memories have been found, and how many points each keyword, vector, and node relationship generated. When you find that the results are always off, adjust the keywords, vectors and edge propagation weights based on the results here.

The memory database is ultimately a database generated by AI and searched by AI, and there is no natural guarantee that every item is accurate. After automatic saving, occasionally go in and take a look, clarify the vague titles, and delete expired conclusions. This is often more useful than simply increasing the number of memories. The clearer it is organized, the greater the chance that the AI ​​will actually remember it next time.

