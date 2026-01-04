import React, { useState } from 'react';

import './Board.css';

const TaskCard = ({ task, onComplete, onEdit, onDelete, board, column }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [editedTask, setEditedTask] = useState({ ...task });
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    const handleSave = async () => {
        try {
            // Normalize empty strings to null for optional fields
            const normalizedTask = {
                ...editedTask,
                description: (editedTask.description && editedTask.description.trim()) || null,
                due_date: editedTask.due_date || null
            };
            await onEdit(normalizedTask, board, column);
            setIsEditing(false);
        } catch (error) {
            console.error('Failed to update task:', error);
        }
    };

    const handleCancel = () => {
        setEditedTask({ ...task });
        setIsEditing(false);
    };

    const handleDeleteClick = () => {
        setShowDeleteConfirm(true);
    };

    const handleDeleteConfirm = async () => {
        try {
            await onDelete(task, board, column);
            setShowDeleteConfirm(false);
        } catch (error) {
            console.error('Failed to delete task:', error);
            // You might want to show an error message to the user here
        }
    };

    const handleDeleteCancel = () => {
        setShowDeleteConfirm(false);
    };

    const getPriorityColor = (priority) => {
        switch (priority) {
            case 1: return 'low';
            case 2: return 'medium';
            case 3: return 'high';
            default: return 'none';
        }
    };

    const handleClick = async () => {
        try {
            await onComplete(task, board, column);
        } catch (error) {
            console.error('Failed to update task:', error);
        }
    };

    return (
        <>
            <div className={`task-card ${task.completed ? 'completed' : ''}`}>
                {isEditing ? (
                    <div className="task-edit-form">
                        <input
                            type="text"
                            value={editedTask.title}
                            onChange={(e) => setEditedTask({ ...editedTask, title: e.target.value })}
                            placeholder="Task title"
                        />
                        <textarea
                            value={editedTask.description || ''}
                            onChange={(e) => setEditedTask({ ...editedTask, description: e.target.value })}
                            placeholder="Task description"
                        />
                        <input
                            type="datetime-local"
                            value={editedTask.due_date || ''}
                            onChange={(e) => setEditedTask({ ...editedTask, due_date: e.target.value })}
                        />
                        <div className="edit-actions">
                            <button onClick={handleSave}>Save</button>
                            <button onClick={handleCancel}>Cancel</button>
                        </div>
                    </div>
                ) : (
                    <>
                        <div className="task-header">
                            <h2>{task.title}</h2>
                            <div className="task-actions">
                                <button
                                    className="complete-button"
                                    onClick={() => onComplete(task, board, column)}
                                    title={task.completed ? "Mark as incomplete" : "Mark as complete"}
                                >
                                    {task.completed ? "✓" : "○"}
                                </button>
                                <button
                                    className="edit-button"
                                    onClick={() => setIsEditing(true)}
                                    title="Edit task"
                                >
                                    ✎
                                </button>
                                <button
                                    className="delete-button"
                                    onClick={handleDeleteClick}
                                    title="Delete task"
                                >
                                    ×
                                </button>
                            </div>
                        </div>
                        <p className="task-description">{task.description || 'No description'}</p>
                        <div className="task-meta">
                            <p className="due-date">
                                Due by: {task.due_date ? new Date(task.due_date).toLocaleString() : 'No due date'}
                            </p>
                        </div>
                    </>
                )}
            </div>
            {showDeleteConfirm && (
                <div className="card-popup-overlay" onClick={handleDeleteCancel}>
                    <div className="card-popup" onClick={(e) => e.stopPropagation()}>
                        <p>A task "{task.title}" is about to be deleted, confirm?</p>
                        <div className="card-popup-buttons">
                            <button onClick={handleDeleteCancel} style={{ backgroundColor: 'white', color: 'black' }}>
                                Cancel
                            </button>
                            <button onClick={handleDeleteConfirm} style={{ backgroundColor: 'red', color: 'white' }}>
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

const Tasks = ({ tasks, onComplete, onEdit, onDelete, board, column }) => {
    return (
        <div className="tasks-list">
            {tasks.map((task, index) => (
                <TaskCard
                    key={task.id || `task-${index}`}
                    task={task}
                    onComplete={onComplete}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    board={board}
                    column={column}
                />
            ))}
        </div>
    );
};

export default Tasks; 
