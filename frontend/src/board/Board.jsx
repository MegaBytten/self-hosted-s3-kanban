import React, { useEffect, useState } from 'react';
import { fetchDirectories, fetchBoardData, createBoard, updateBoard, deleteBoard, renameColumn, deleteColumn, updateTask, deleteTask } from '../utils/requests';
import Tasks from './Tasks';
import AddTaskOverlay from './AddTaskOverlay';
import './Board.css';

const Board = () => {
    // Navigating and loading boards
    const [directories, setDirectories] = useState(); // State for directories (tabs - boards)
    const [activeBoard, setActiveBoard] = useState();
    const [boardData, setBoardData] = useState({ columns: [] }); // Initialize with empty columns array
    
    // Support Vars for data loading / error handling
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    
    // Vars used for creating new boards
    const [isAddingBoard, setIsAddingBoard] = useState(false);
    const [newBoardName, setNewBoardName] = useState('');
    
    // Vars used for creating new column
    const [isAddingColumn, setIsAddingColumn] = useState(false);
    const [newColumnTitle, setNewColumnTitle] = useState('');
    
    // Vars used for creating new cards
    const [isCardPopupVisible, setIsCardPopupVisible] = useState(false);
    const [selectedColumn, setSelectedColumn] = useState(null);

    // Vars used for editing boards
    const [editingBoard, setEditingBoard] = useState(null);
    const [editedBoardName, setEditedBoardName] = useState('');
    
    // Vars used for editing columns
    const [editingColumn, setEditingColumn] = useState(null);
    const [editedColumnName, setEditedColumnName] = useState('');
    
    // Fetch Directories (boards) when component mounts
    useEffect(() => {
        const fetchAndSetDirectories = async () => {
            try {
                const directories = await fetchDirectories();
                setDirectories(directories); 
            } catch (error) {
                console.error('Failed to load directories:', error);
                setError('Failed to load directories.');
            }
        };
        fetchAndSetDirectories();
    }, []);
    
    // Load board data when active board changes
    useEffect(() => {
        const loadBoardData = async () => {
            if (activeBoard) {
                setLoading(true);
                setError(null);
                try {
                    const data = await fetchBoardData(activeBoard);
                    
                    if (!data || (Array.isArray(data) && data.length === 0) || (typeof data === 'object' && Object.keys(data).length === 0)) {
                        console.log(`Successfully requested and got board data for [BOARD: ${activeBoard}], but it seems empty.`);
                        // Clear the board data when switching to an empty board
                        setBoardData({ columns: [] });
                    } else {
                        console.log(`Successfully requested and got board data for [BOARD: ${activeBoard}].`);
                        setBoardData(data);
                    }
                } catch (error) {
                    console.error('Failed to load board:', error);
                    setError('Failed to load board data.');
                    // Clear the board data on error
                    setBoardData({ columns: [] });
                } finally {
                    setLoading(false);
                }
            }
        };
        loadBoardData();
    }, [activeBoard]);
    
    // Function to handle adding a new board
    const handleAddBoard = async () => {
        const trimmedName = newBoardName.trim();

        if (!trimmedName) {
            alert("Board name cannot be empty!");
            return;
        }
        
        var special_chars = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]+/;
        if(special_chars.test(trimmedName)){
            alert("Board name cannot contain special chars!")
            return
        }

        setDirectories(prevState => [...prevState, trimmedName]);
        
        console.log(`creating new board: ${newBoardName}`);
        let results = await createBoard(newBoardName);
        console.log(results);
        
        setNewBoardName('');
        setIsAddingBoard(false);
    };
    
    // Function to handle adding a new column
    const handleAddColumn = () => {
        setNewColumnTitle(newColumnTitle.trim())
        
        var special_chars = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]+/;
        if(special_chars.test(newColumnTitle)){
            console.log("Column name cannot contain special chars!")
            return
        }
        
        if (newColumnTitle.trim()) {
            const newColumn = {
                name: newColumnTitle,
                tasks: []
            };
            setBoardData(prevState => ({
                ...prevState,
                columns: [...prevState.columns, newColumn]
            }));
            
            setNewColumnTitle('');
            setIsAddingColumn(false);
        }
    };

    // Function to handle editing a board
    const handleEditBoard = async (oldName, newName) => {
        const trimmedName = newName.trim();

        if (!trimmedName) {
            alert("Board name cannot be empty!");
            return;
        }
        
        var special_chars = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]+/;
        if(special_chars.test(trimmedName)){
            alert("Board name cannot contain special chars!")
            return;
        }

        try {
            await updateBoard(oldName, trimmedName);
            setDirectories(prevState => 
                prevState.map(dir => dir === oldName ? trimmedName : dir)
            );
            if (activeBoard === oldName) {
                setActiveBoard(trimmedName);
            }
            setEditingBoard(null);
            setEditedBoardName('');
        } catch (error) {
            console.error('Failed to update board:', error);
            alert('Failed to update board. Please try again.');
        }
    };

    // Function to handle deleting a board
    const handleDeleteBoard = async (boardName) => {
        if (window.confirm(`Are you sure you want to delete the board "${boardName}"? This action cannot be undone.`)) {
            try {
                const response = await deleteBoard(boardName);
                if (response.message) {
                    setDirectories(prevState => prevState.filter(dir => dir !== boardName));
                    if (activeBoard === boardName) {
                        setActiveBoard(null);
                        setBoardData({ columns: [] });
                    }
                }
            } catch (error) {
                console.error('Failed to delete board:', error);
                alert('Failed to delete board. Please try again.');
            }
        }
    };

    // Function to handle editing a column
    const handleEditColumn = async (oldName, newName) => {
        const trimmedName = newName.trim();

        if (!trimmedName) {
            alert("Column name cannot be empty!");
            return;
        }
        
        var special_chars = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]+/;
        if(special_chars.test(trimmedName)){
            alert("Column name cannot contain special chars!")
            return;
        }

        try {
            await renameColumn(activeBoard, oldName, trimmedName);
            setBoardData(prevState => ({
                ...prevState,
                columns: prevState.columns.map(col => 
                    col.name === oldName ? { ...col, name: trimmedName } : col
                )
            }));
            setEditingColumn(null);
            setEditedColumnName('');
        } catch (error) {
            console.error('Failed to update column:', error);
            alert('Failed to update column. Please try again.');
        }
    };

    // Function to handle deleting a column
    const handleDeleteColumn = async (columnName) => {
        if (window.confirm(`Are you sure you want to delete the column "${columnName}"? This action cannot be undone.`)) {
            try {
                const response = await deleteColumn(activeBoard, columnName);
                if (response.message) {
                    setBoardData(prevState => ({
                        ...prevState,
                        columns: prevState.columns.filter(col => col.name !== columnName)
                    }));
                }
            } catch (error) {
                console.error('Failed to delete column:', error);
                alert('Failed to delete column. Please try again.');
            }
        }
    };

    const handleTaskComplete = async (task, board, column) => {
        try {
            const updatedTask = { ...task, completed: !task.completed };
            await updateTask(task, updatedTask, board, column);
            
            setBoardData(prev => ({
                ...prev,
                columns: prev.columns.map(col => 
                    col.name === column
                        ? {
                            ...col,
                            tasks: col.tasks.map(t => 
                                t.id === task.id ? updatedTask : t
                            )
                        }
                        : col
                )
            }));
        } catch (error) {
            console.error('Failed to update task:', error);
        }
    };

    const handleTaskEdit = async (updatedTask, board, column) => {
        try {
            const oldTask = boardData.columns
                .find(col => col.name === column)
                ?.tasks.find(t => t.id === updatedTask.id);
            
            if (!oldTask) return;

            await updateTask(oldTask, updatedTask, board, column);
            
            setBoardData(prev => ({
                ...prev,
                columns: prev.columns.map(col => 
                    col.name === column
                        ? {
                            ...col,
                            tasks: col.tasks.map(t => 
                                t.id === updatedTask.id ? updatedTask : t
                            )
                        }
                        : col
                )
            }));
        } catch (error) {
            console.error('Failed to update task:', error);
        }
    };

    const handleTaskDelete = async (task, board, column) => {
        try {
            await deleteTask(task, board, column);
            
            setBoardData(prev => ({
                ...prev,
                columns: prev.columns.map(col => 
                    col.name === column
                        ? {
                            ...col,
                            tasks: col.tasks.filter(t => t.id !== task.id)
                        }
                        : col
                )
            }));
        } catch (error) {
            console.error('Failed to delete task:', error);
        }
    };

    return (
        <div className="tasks-tab-container">
            <div className="boards">
                <h2 className='boards-title'>Boards</h2>
                <div className='boards-boards'>
                    {directories && directories.map((directory) => (
                        <div key={directory} className="board-button-container">
                            {editingBoard === directory ? (
                                <div className="board-edit-form">
                                    <input
                                        type="text"
                                        value={editedBoardName}
                                        onChange={(e) => setEditedBoardName(e.target.value)}
                                        placeholder="Enter board name"
                                    />
                                    <div className='button-grid'>
                                        <button 
                                            onClick={() => handleEditBoard(directory, editedBoardName)}
                                            style={{ color: 'green' }}
                                        >
                                            Save
                                        </button>
                                        <button
                                            onClick={() => {
                                                setEditingBoard(null);
                                                setEditedBoardName('');
                                            }}
                                            style={{ color: 'red' }}
                                            className='no-background'
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="board-button-wrapper">
                                    <button
                                        className={`board-button ${activeBoard === directory ? 'active' : ''}`}
                                        onClick={() => setActiveBoard(directory)}
                                    >
                                        {directory.toUpperCase()}
                                    </button>
                                    <div className="board-actions">
                                        <button
                                            className="edit-board-button"
                                            onClick={() => {
                                                setEditingBoard(directory);
                                                setEditedBoardName(directory);
                                            }}
                                            title="Edit board"
                                        >
                                            ✎
                                        </button>
                                        <button
                                            className="delete-board-button"
                                            onClick={() => handleDeleteBoard(directory)}
                                            title="Delete board"
                                        >
                                            ×
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                    {!isAddingBoard ? (
                        <button
                            className="board-button"
                            onClick={() => setIsAddingBoard(true)}
                        >
                            + Add New Board
                        </button>
                    ) : (
                        <div className="board-add-prompt">
                            <input
                                type="text"
                                value={newBoardName}
                                onChange={(e) => setNewBoardName(e.target.value)}
                                placeholder="Enter board name"
                            />
                            <div className='button-grid'>
                                <button onClick={handleAddBoard} style={{ color: 'green' }}>Add</button>
                                <button
                                    onClick={() => setIsAddingBoard(false)}
                                    style={{ color: 'red' }}
                                    className='no-background'
                                >Cancel</button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
                
            {loading && <div className="loading">Loading board...</div>}
            {error && <p className="error-message">{error}</p>}

            {/* Only show columns section when a board is selected */}
            {activeBoard ? (
                <>
                    <h3>Columns</h3>
                    {!error && boardData && (
                        <div className="board-columns-container">
                            {boardData.columns.map((column) => (
                                <div key={column.name} className="board-column">
                                    {editingColumn === column.name ? (
                                        <div className="column-edit-form">
                                            <input
                                                type="text"
                                                value={editedColumnName}
                                                onChange={(e) => setEditedColumnName(e.target.value)}
                                                placeholder="Enter column name"
                                            />
                                            <div className='button-grid'>
                                                <button 
                                                    onClick={() => handleEditColumn(column.name, editedColumnName)}
                                                    style={{ color: 'green' }}
                                                >
                                                    Save
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        setEditingColumn(null);
                                                        setEditedColumnName('');
                                                    }}
                                                    style={{ color: 'red' }}
                                                    className='no-background'
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="column-header">
                                            <h2>{column.name.toUpperCase()}</h2>
                                            <div className="column-actions">
                                                <button
                                                    className="edit-column-button"
                                                    onClick={() => {
                                                        setEditingColumn(column.name);
                                                        setEditedColumnName(column.name);
                                                    }}
                                                    title="Edit column"
                                                >
                                                    ✎
                                                </button>
                                                <button
                                                    className="delete-column-button"
                                                    onClick={() => handleDeleteColumn(column.name)}
                                                    title="Delete column"
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                    <Tasks
                                        tasks={column.tasks}
                                        onComplete={handleTaskComplete}
                                        onEdit={handleTaskEdit}
                                        onDelete={handleTaskDelete}
                                        board={activeBoard}
                                        column={column.name}
                                    />
                                    <button
                                        className="add-card-button"
                                        onClick={() => {
                                            setSelectedColumn(column.name);
                                            setIsCardPopupVisible(true);
                                        }}
                                    >
                                        + Add Card
                                    </button>
                                </div>
                            ))}
                            
                            {!isAddingColumn ? (
                                <button className="board-column board-column-new" onClick={() => setIsAddingColumn(true)}>
                                    + Add New Column
                                </button>
                            ) : (
                                <div className="board-columns-new-prompt">
                                    <p>Add Column</p>
                                    <input
                                        type="text"
                                        value={newColumnTitle}
                                        onChange={(e) => setNewColumnTitle(e.target.value)}
                                        placeholder="Enter column title"
                                    />
                                    <div className='button-grid'>
                                        <button onClick={handleAddColumn} style={{ color: 'green' }}>Add</button>
                                        <button
                                            onClick={() => setIsAddingColumn(false)}
                                            style={{ color: 'red' }}
                                            className='no-background'
                                        >Cancel</button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </>
            ) : (
                <div className="no-board-selected">
                    <p>Select a board to view its columns</p>
                </div>
            )}
                
            {isCardPopupVisible && (
                <AddTaskOverlay
                    column={selectedColumn}
                    board={activeBoard}
                    onSave={(task) => {
                        console.log("Task saved:", task);
                    }}
                    onCancel={() => setIsCardPopupVisible(false)}
                    setBoardData={setBoardData}
                />
            )}
        </div>
    );
};

export default Board; 